import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import * as flowers from '../dist/flowers-engine.js';
import * as snooker from '../dist/snooker-engine.js';
import * as drills from '../dist/snooker-drills.js';
import * as cpu from '../dist/snooker-cpu.js';

const read=name=>readFileSync(new URL('../dist/'+name,import.meta.url),'utf8');
const code=name=>read(name).replace(/^import .*?;$/gm,'');
const key='canopy.sound';

function start(game,store=new Map(),api='AudioContext'){
 const events={},contexts=[],tones=[],nodes={};
 const listen=(name,fn)=>(events[name]??=[]).push(fn);
 const emit=(name,extra={})=>events[name]?.forEach(fn=>fn(extra));
 const localStorage={getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)};
 const window={addEventListener:listen};
 class Audio {
  constructor(){this.currentTime=0;this.state='suspended';contexts.push(this);}
  async resume(){this.state='running';}
  async close(){this.state='closed';}
  createGain(){
   const node={peak:0,gain:{
    setValueAtTime:v=>assert.ok(v>=0),
    exponentialRampToValueAtTime:v=>{assert.ok(v>0&&v<=.2);node.peak=Math.max(node.peak,v);}
   },connect(){}};
   return node;
  }
  createOscillator(){
   const o={
    frequency:{
     setValueAtTime:hz=>{o.hz=hz;},
     exponentialRampToValueAtTime:hz=>{o.endHz=hz;}
    },
    connect(node){o.gain=node;},start(t){o.startAt=t;tones.push(o);},stop(t){o.stopAt=t;}
   };
   return o;
  }
 }
 if(api)window[api]=Audio;
 const document={body:{dataset:{game}},addEventListener:listen,getElementById:id=>nodes[id]};
 const realm=vm.createContext({window,document,localStorage,navigator:{onLine:false}});
 vm.runInContext(code('entry.js'),realm);
 return {sound:realm.canopySound,emit,tones,contexts,nodes,store,realm};
}

test('Game audio · the library switch persists globally without touching game saves',()=>{
 const {nodes,realm,store,sound,emit}=start('jade',new Map([['save','unchanged']]));
 nodes.gameSound={setAttribute(k,v){this[k]=v;}};
 nodes.soundNote={};
 const library=read('library.js');
 const setup=library.slice(library.indexOf('function setupSound()'),library.indexOf("$('settings').onclick="));
 vm.runInContext('const $=id=>document.getElementById(id);'+setup+';setupSound()',realm);
 assert.equal(nodes.gameSound['aria-checked'],'true');
 emit('pointerdown');
 const ctx=sound.context();
 const observed=[];
 sound.onChange(()=>observed.push(sound.enabled()));
 nodes.gameSound.onclick();
 assert.equal(nodes.gameSound['aria-checked'],'false');
 assert.equal(store.get(key),'off');
 emit('storage',{key});
 assert.equal(ctx.state,'closed');
 assert.equal(sound.context(),null);
 assert.equal(start('glow',store).sound.enabled(),false);
 nodes.gameSound.onclick();
 emit('pageshow',{persisted:true});
 assert.deepEqual(observed,[false,true]);
 assert.equal(sound.context(),null,'returning to the tab does not play an effect');
 assert.equal(store.get('save'),'unchanged');
 assert.equal(store.get(key),'on');
});

test('Game audio · every shared voice makes a distinct, brief cue after a gesture',()=>{
 const profiles=new Set();
 for(const id of ['alibi','crown','marbles','fern','prism','gems','bloom','cats','flowers','glow','jade','loose','slip','sudoku','summit','tide','wind']){
  assert.match(read(id+'.js'),/canopySound\?\.play/);
  const {sound,tones,contexts,emit}=start(id);
  sound.play('move');assert.equal(contexts.length,0);
  emit('pointerdown');
  assert.equal(tones.length,0,'no generic click sound');
  sound.play('move');
  assert.ok(tones.length>0);
  profiles.add(tones.map(t=>[t.hz,t.endHz,t.stopAt].join('/')).join(' '));
  for(const cue of ['pair','bonus','win','error','undo'])sound.play(cue);
  for(const t of tones){
   assert.ok(t.hz>0&&t.endHz>0);
   assert.ok(t.startAt<t.stopAt&&t.stopAt<1);
  }
  assert.equal(contexts.length,1,'reuse one context per page');
 }
 assert.equal(profiles.size,17);
});

test('Motor Racers and Moonmoth · distinctive game cues respect the library mute setting',()=>{
 for(const [id,cues] of [['motor',['count','go','boost','pulse','bump']],['moonmoth',['tick','light','catch','lose','win']]]){
  const {sound,emit,tones,store}=start(id);
  sound.play(cues[0]);
  assert.equal(tones.length,0);
  emit('pointerdown');
  const profiles=new Set();
  for(const event of cues){
   const before=tones.length;
   sound.play(event);
   const notes=tones.slice(before);
   assert.ok(notes.length>=2);
   profiles.add(notes.map(t=>[t.hz,t.endHz,t.stopAt].join('/')).join(' '));
  }
  assert.equal(profiles.size,cues.length);
  store.set(key,'off');emit('storage',{key});
  const count=tones.length;
  for(const event of cues)sound.play(event);
  assert.equal(tones.length,count);
 }
});

test('Game audio · interrupted iOS audio, fast swipe events and hidden pages',()=>{
 const {sound,emit,tones,contexts,realm}=start('glow',new Map(),'webkitAudioContext');
 emit('touchend');
 const ctx=sound.context();
 ctx.state='interrupted';emit('touchend');
 assert.equal(ctx.state,'running');
 sound.play('tick',1);const count=tones.length;
 assert.ok(count>0);
 for(let i=0;i<20;i++)sound.play('tick',i);
 assert.equal(tones.length,count);
 ctx.currentTime+=.06;
 sound.play('tick',2);
 assert.equal(tones.length,2*count);
 realm.document.hidden=true;
 sound.play('win');
 assert.equal(tones.length,2*count);
 emit('pagehide');
 assert.equal(ctx.state,'closed');
 realm.document.hidden=false;emit('pageshow',{persisted:true});emit('keydown');
 assert.equal(contexts.length,2);
 assert.equal(sound.context().state,'running');
});

test('Rally · short distinct impacts scale smoothly with swing speed and work on a shared iOS audio clock',()=>{
 const {sound,emit,tones,contexts}=start('rally',new Map(),'webkitAudioContext');
 sound.play('bat');assert.equal(contexts.length,0);
 emit('pointerdown');
 const ctx=sound.context(),profiles=new Map();
 for(const kind of ['bat','rival','bounce','net']){
  let lastHz=0,lastGain=0;
  for(let step=0;step<=6;step++){
   ctx.currentTime+=.37;
   const before=tones.length;
   sound.play(kind,step);
   const hit=tones.slice(before);
   assert.equal(hit.length,3);
   for(const tone of hit){
    assert.equal(tone.startAt,ctx.currentTime);
    assert.ok(tone.stopAt>tone.startAt&&tone.stopAt-tone.startAt<.1);
    assert.ok(tone.hz>tone.endHz&&tone.endHz>0);
   }
   assert.ok(hit[0].hz>lastHz);
   lastHz=hit[0].hz;
   const peak=hit.reduce((sum,t)=>sum+t.gain.peak,0);
   assert.ok(peak>lastGain&&peak<.16);
   lastGain=peak;
  }
  profiles.set(kind,{gain:lastGain,hz:lastHz});
 }
 assert.equal(new Set([...profiles.values()].map(p=>p.hz)).size,4);
 assert.ok(profiles.get('bat').gain>profiles.get('rival').gain);
 assert.ok(profiles.get('bounce').gain>profiles.get('net').gain);
 assert.equal(contexts.length,1);
});

test('Rally · point, win and error phrases survive interruptions and respect global mute',()=>{
 const {sound,emit,tones,store,realm}=start('rally');
 emit('touchend');
 const ctx=sound.context();ctx.state='interrupted';
 function cue(event){
  const start=tones.length;
  sound.play(event);
  return tones.slice(start).filter((_,i)=>!(i%2));
 }
 const point=cue('point'),win=cue('win'),miss=cue('error');
 assert.equal(ctx.state,'running');
 assert.equal(point.length,2);
 assert.ok(point[1].startAt>point[0].startAt&&point[1].hz>point[0].hz);
 assert.equal(win.length,4);
 assert.ok(miss[1].hz<miss[0].hz);
 assert.equal(cue('tick').length,1);
 assert.equal(cue('tick').length,0);
 assert.ok(cue('bat').length>0,'a tick never swallows an impact');
 realm.document.hidden=true;
 assert.equal(cue('rival').length,0);
 realm.document.hidden=false;
 store.set(key,'off');emit('storage',{key});
 assert.equal(ctx.state,'closed');
 for(const event of ['bat','rival','bounce','net','point','win','error','tick']){
  emit('pointerup');assert.equal(cue(event).length,0);
 }
});

test('Game audio · global and local mute, missing APIs and blocked storage degrade silently',()=>{
 const muted=start('slip',new Map([[key,'off']]));
 muted.emit('click');muted.sound.play('bonus');assert.equal(muted.contexts.length,0);
 const local=start('snooker');
 local.nodes.sound={getAttribute:()=> 'false'};
 local.emit('pointerup');assert.equal(local.contexts.length,0);
 const blocked=()=>{throw Error('storage not available');};
 const none=start('wind',{get:blocked,set:blocked},null);
 none.emit('pointerdown');none.sound.play('win');assert.equal(none.contexts.length,0);
});

test('Game audio · Flower Room plays one cue per flower and never on restore',()=>{
 const {realm,sound,emit,nodes,tones,store}=start('flowers');
 const html=read('flowers.html');
 for(const [,id] of html.matchAll(/ id="([^"]+)"/g)){
  nodes[id]={setAttribute(){},focus(){},querySelector:()=>({getAttribute:()=>id+'.webp'})};
 }
 Object.assign(realm,flowers,{performance:{now:()=>1000}});
 const open=()=>vm.runInContext('(()=>{'+code('flowers.js')+'})()',realm);
 open();assert.equal(tones.length,0);
 emit('click');nodes.daisy.onclick();
 const first=tones.length;assert.ok(first>0);
 for(let i=0;i<3;i++)nodes.arrange.onclick();
 assert.equal(tones.length,4*first);
 nodes.sunflower.onclick();
 assert.ok(tones.length>5*first);
 const complete=tones.length;
 assert.equal(nodes.finished.hidden,false);
 open();assert.equal(tones.length,complete);
 store.set(key,'off');emit('storage',{key});
 assert.equal(sound.enabled(),false);
 nodes.again.onclick({detail:0});nodes.poppy.onclick();
 assert.equal(tones.length,complete);
 assert.match(nodes.feedback.textContent,/poppy added/);
});

test('Game audio · Snooker preserves local mute separately and resumes after a master mute',()=>{
 const saveKey='canopy.snooker.v1';
 const {realm,emit,nodes,tones,store,contexts}=start('snooker');
 const saved=()=>JSON.parse(store.get(saveKey)).sound;
 store.set(saveKey,JSON.stringify({sound:false}));
 for(const [,id] of read('snooker.html').matchAll(/ id="([^"]+)"/g)){
  nodes[id]={
   style:{},classList:{toggle(){}},addEventListener(){},
   setAttribute(k,v){this[k]=String(v);},getAttribute(k){return this[k];}
  };
 }
 Object.assign(realm,snooker,drills,cpu,{
  createView:()=>({render(){}}),ResizeObserver:class {observe(){}},
  setTimeout(){},clearTimeout(){},matchMedia:()=>({matches:false}),performance:{now:()=>0}
 });
 vm.runInContext('(()=>{'+code('snooker.js')+'})()',realm);
 const button=nodes.sound;
 const press=()=>{emit('click');button.onclick();};
 assert.equal(button['aria-pressed'],'false');
 assert.equal(saved(),false);
 press();
 assert.equal(button['aria-pressed'],'true');
 assert.equal(saved(),true);
 assert.equal(tones.length,2,'one impact with two partials');
 store.set(key,'off');emit('storage',{key});
 assert.equal(button['aria-pressed'],'false');
 press();
 assert.equal(saved(),true);
 assert.match(nodes.state.textContent,/library settings/);
 assert.equal(tones.length,2);
 store.set(key,'on');emit('storage',{key});
 assert.equal(button['aria-pressed'],'true');
 press();press();
 assert.equal(contexts.length,2);
 assert.equal(tones.length,4,'first impact on the new audio clock is audible');
});

test('Kickabout · distinct impacts, short goal whistle and match cues use the shared audio switch',()=>{
 const {sound,emit,contexts,tones,store}=start('kickabout',new Map(),'webkitAudioContext');
 sound.play('kick',6);assert.equal(contexts.length,0);
 emit('touchend');
 const ctx=sound.context();
 function cue(event,step=0){
  const before=tones.length;
  sound.play(event,step);
  return tones.slice(before);
 }
 const hits=['kick','tackle','block','take','wall','post','save'];
 const frequencies=new Set();
 for(const event of hits){
  const soft=cue(event),loud=cue(event,6);
  assert.equal(soft.length,event==='tackle'?3:2);
  assert.equal(loud.length,soft.length);
  assert.ok(loud[0].gain.peak>soft[0].gain.peak);
  frequencies.add(loud[0].hz);
  for(const tone of loud){
   assert.ok(tone.hz>tone.endHz&&tone.endHz>0);
   assert.ok(tone.stopAt>tone.startAt&&tone.stopAt-ctx.currentTime<.25);
  }
  ctx.currentTime+=.5;
 }
 assert.equal(frequencies.size,hits.length);
 const [first,second]=cue('goal');
 assert.ok(first.stopAt<second.startAt&&second.stopAt-ctx.currentTime<.4);
 assert.ok(second.hz>first.hz);
 assert.equal(cue('win').length,8);
 assert.equal(cue('error').length,4);
 assert.equal(contexts.length,1);
 store.set(key,'off');emit('storage',{key});
 for(const event of [...hits,'goal','error','win'])assert.equal(cue(event).length,0);
});

test('Pinewater · swing cues and water impacts use the shared mute setting',()=>{
 const {sound,emit,tones,store}=start('golf');
 emit('touchend');
 for(const name of ['strike','putt','bounce','splash']){
  const n=tones.length;sound.play(name);assert.ok(tones.length>=n+2);
 }
 const n=tones.length;
 store.set(key,'off');emit('storage',{key});sound.play('strike');
 assert.equal(tones.length,n);
});

test('Barnstack · drops, impacts and rising merge chimes work offline and respect the master switch',()=>{
 const {sound,emit,tones,contexts,store}=start('barnstack',new Map(),'webkitAudioContext');
 sound.play('merge',2);
 assert.equal(tones.length,0);
 emit('touchend');
 function cue(event,tier){
  const n=tones.length;
  sound.play(event,tier);
  return tones.slice(n);
 }
 const drop=cue('drop',0),land=cue('land',0),pop=cue('pop',0);
 assert.equal(pop.length,2);
 assert.ok(pop.every(note=>note.stopAt<.15&&note.endHz>note.hz));
 assert.equal(drop.length,2);
 assert.equal(land.length,2);
 assert.ok(drop[0].hz>land[0].hz);
 assert.ok(land[0].hz>cue('land',7)[0].hz);
 let last=0;
 for(let tier=1;tier<=10;tier++){
  const chord=cue('merge',tier);
  assert.equal(chord.length,3);
  assert.ok(chord[0].hz>last&&chord[1].startAt>chord[0].startAt);
  assert.ok(chord.every(note=>note.stopAt<.4&&note.gain.peak<=.05));
  last=chord[0].hz;
 }
 assert.equal(contexts.length,1);
 store.set(key,'off');emit('storage',{key});
 for(const event of ['drop','land','merge','pop'])assert.equal(cue(event,2).length,0);
});
