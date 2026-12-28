import {create,restore,step,position} from './motor-engine.js';
import {tracks,point} from './motor-tracks.js';
import {createView} from './motor-view.js';

const $=id=>document.getElementById(id);
const riders=['pip','ted','winston'],names={pip:'Pip',ted:'Ted',winston:'Winston',clover:'Clover'};
const colors={pip:'#ff452f',ted:'#ffb218',winston:'#2187ff',clover:'#b57bff'};
const gearNames=['Easy','Cruise','Sport','Expert','Pro','Legend'];
const items={pulse:'Pulse',star:'Shield',slick:'Slick'};
const key='anothergo.motor.v1', audio=globalThis.canopySound;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const ui=$('modal'),canvas=$('view'),map=$('map').getContext('2d');
function timeLabel(seconds){
 const cs=Math.floor(seconds*100+1e-7);
 return Math.floor(cs/6000)+':'+String(Math.floor(cs/100)%60).padStart(2,'0')+'.'+String(cs%100).padStart(2,'0');
}
const ordinal=n=>n+['','st','nd','rd','th'][n];
const icon=id=>'<svg aria-hidden="true"><use href="#'+id+'"/></svg>';
const settings=s=>({track:s.track,gear:s.gear,laps:s.laps,rider:s.rider});
const courseKey=s=>[s.track,s.gear,s.laps].join('/');
let saved;
try{saved=JSON.parse(localStorage.getItem(key));}catch{}
let state=restore(saved?.round),prefs=settings(state||create(saved?.prefs||{}));
let muted=saved?.muted===true,view,playing=false,frame=0,stamp=0,lastSave=-1,toastUntil=0,scoreKey='';
const best={};
for(const [id,t] of Object.entries(saved?.best||{})){
 if(/^[0-2]\/[1-6]\/[3-7]$/.test(id)&&Number.isFinite(t)&&t>0)best[id]=t;
}
if(state?.phase==='finish')state=null;
function save(){
 try{localStorage.setItem(key,JSON.stringify({prefs,muted,best,round:state?.phase==='finish'?null:state}));}catch{}
}
function sound(event,n=0){if(!muted)audio?.play(event,n);}
function audioUI(){
 const on=audio?.enabled()!==false&&!muted;
 $('sound').setAttribute('aria-pressed',String(on));
 $('sound').setAttribute('aria-label',on?'Mute sounds':'Turn on sounds');
 if(!on)stopMotor();
}
let engine;
function stopMotor(){
 if(!engine)return;
 try{engine.voice.stop();engine.gain.disconnect();}catch{}
 engine=null;
}
function motor(b){
 if(muted||!b.speed||audio?.enabled()===false){stopMotor();return;}
 try{
  if(!engine){
   const ctx=audio?.context();if(!ctx)return;
   const voice=ctx.createOscillator(),gain=ctx.createGain();
   voice.type='triangle';gain.gain.value=0;
   voice.connect(gain);gain.connect(ctx.destination);voice.start();
   engine={ctx,voice,gain};
  }
  const {ctx,voice,gain}=engine;
  voice.frequency.setTargetAtTime(58+b.speed*2.1+(b.boost?28:0)+Math.sin(state.time*44)*1.4,ctx.currentTime,.08);
  gain.gain.setTargetAtTime(b.speed*.00043,ctx.currentTime,.08);
 }catch{stopMotor();}
}
function button(label,action,primary=false){
 const b=document.createElement('button');b.textContent=label;
 if(primary)b.className='primary';
 b.onclick=()=>{ui.close();action();};
 $('actions').append(b);
}
let cancel;
function panel(title,detail,primary,action,extras=[]){
 $('heading').textContent=title;$('details').innerHTML=detail;$('actions').replaceChildren();
 button(primary,action,true);
 for(const [label,fn] of extras)button(label,fn);
 cancel=action;
 if(!ui.open)ui.showModal();
}
ui.oncancel=e=>{e.preventDefault();ui.close();cancel?.();};
const rules='<p>Finish all the laps ahead of the other three riders. Gear 1 is the easiest. Higher gears mean faster bikes and tougher rivals.</p>'+
 '<p>Hold <b>Gas</b> with your right thumb. Steer with your left and release the throttle to take tighter bends. Grass and sand slow you down.</p>'+
 '<p>'+icon('bolt')+'<b>Boost</b> lasts 2 seconds and recharges every 12 seconds. Tap it or slide up from Gas to boost without lifting your thumb.</p>'+
 '<p>Ride through a blue box, then tap the item above the steering buttons.</p>'+
 '<p>'+icon('pulse')+'<b>Pulse</b> slows rivals within 20 metres.</p>'+
 '<p>'+icon('star')+'<b>Shield</b> protects you for 6 seconds.</p>'+
 '<p>'+icon('slick')+'<b>Slick</b> leaves a slippery patch behind.</p>'+
 '<p>Keyboard controls use the arrow keys or W, A and D, Space to boost, E to use an item and Esc to pause.</p>';
function help(back){panel('How to race',rules,'Got it',back);}
$('help').onclick=()=>help(()=>{});
$('sound').onclick=()=>{
 if(audio?.enabled()===false){
  panel('Sounds are off','<p>Turn on Game sounds in the library settings to hear your bike and race cues.</p>','OK',()=>{});return;
 }
 muted=!muted;save();audioUI();sound('tick');
};
audio?.onChange(audioUI);
audioUI();

function bounds(t){
 const line=tracks[t].line,xs=line.map(p=>p.x),zs=line.map(p=>p.z);
 const lo=Math.min(...xs),hi=Math.max(...xs),top=Math.min(...zs),bottom=Math.max(...zs);
 return {cx:(lo+hi)/2,cy:(top+bottom)/2,width:hi-lo,height:bottom-top};
}
function courseArt(t){
 const {cx,cy,width,height}=bounds(t);
 const scale=Math.min(120/width,74/height);
 const path=tracks[t].line.filter((_,i)=>i%6===0).map(p=>Math.round(82+(p.x-cx)*scale)+','+Math.round(49+(p.z-cy)*scale)).join(' ');
 const [a,b,c]=[['#32904b','#a8da5c','#f8e45d'],['#144f5e','#3bb58d','#9fe7bd'],['#ee737a','#ffae4b','#ffd26d']][t];
 return '<svg viewBox="0 0 164 98" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><defs><linearGradient id="wash'+t+'" x2=".65" y2="1"><stop stop-color="'+a+'"/><stop offset="1" stop-color="'+b+'"/></linearGradient></defs>'+
  '<rect width="164" height="98" fill="url(#wash'+t+')"/><path d="M0 91 32 53 68 82 107 38 164 72V98H0" fill="'+c+'" opacity=".4"/>'+
  '<circle cx="32" cy="23" r="12" fill="'+c+'"/><path d="M0 0h26L0 54ZM164 35l-30 63h30Z" fill="#ffffff27"/>'+
  '<polygon points="'+path+'" stroke="#102952" stroke-width="14" fill="#17395a35" stroke-linejoin="round"/><polygon points="'+path+'" fill="none" stroke="white" stroke-width="7" stroke-linejoin="round"/>'+
  '<circle cx="'+(82+(tracks[t].line[0].x-cx)*scale)+'" cy="'+(49+(tracks[t].line[0].z-cy)*scale)+'" r="7" fill="#ff4435" stroke="white" stroke-width="3"/></svg>';
}
function options(container,field,list,start,html){
 list.forEach((name,i)=>{
  const b=document.createElement('button');b.innerHTML=html(i,name);b.dataset.value=i+start;
  b.setAttribute('aria-label',name);
  b.onclick=()=>{prefs[field]=i+start;refresh();sound('tick',i);};$(container).append(b);
 });
}
options('tracks','track',tracks.map(t=>t.name),0,(i,name)=>courseArt(i)+name);
options('gears','gear',gearNames.map((g,i)=>'Gear '+(i+1)+', '+g),1,i=>String(i+1));
function refresh(){
 const {rider,track,laps,gear}=prefs;
 $('badge').textContent=[9,10,1][riders.indexOf(rider)];
 $('rider').style.setProperty('--bike',colors[rider]);
 $('rider').querySelector('b').textContent=names[rider];
 for(const [id,value] of [['tracks',track],['gears',gear]]){
  for(const b of $(id).children)b.setAttribute('aria-pressed',String(Number(b.dataset.value)===value));
 }
 $('length').textContent=tracks[track].length+' m per lap';
 $('difficulty').textContent=gearNames[gear-1];
 $('minus').disabled=laps===3;$('plus').disabled=laps===7;
 $('laps').textContent=laps;
 const record=best[courseKey(prefs)];
 $('best').textContent=record?'Best '+timeLabel(record):'';
 save();request();
}
function changeRider(diff){
 prefs.rider=riders[(riders.indexOf(prefs.rider)+diff+riders.length)%riders.length];
 sound('tick',riders.indexOf(prefs.rider));refresh();
}
$('previous').onclick=()=>changeRider(-1);$('next').onclick=()=>changeRider(1);
$('minus').onclick=()=>{prefs.laps=Math.max(3,prefs.laps-1);sound('tick');refresh();};
$('plus').onclick=()=>{prefs.laps=Math.min(7,prefs.laps+1);sound('tick',2);refresh();};
let swipe;
$('turntable').onpointerdown=e=>{swipe=e.clientX;e.currentTarget.setPointerCapture(e.pointerId);};
$('turntable').onpointerup=e=>{if(Math.abs(e.clientX-swipe)>36)changeRider(e.clientX<swipe?1:-1);};

let mapCoords,mapPath;
function prepareMap(){
 const {cx,cy,width,height}=bounds(state.track);
 const factor=Math.min(212/width,183/height);
 mapCoords=p=>[130+(p.x-cx)*factor,112+(p.z-cy)*factor];
 mapPath=new Path2D();
 tracks[state.track].line.forEach((p,i)=>{if(i%5===0)mapPath.lineTo(...mapCoords(p));});mapPath.closePath();
}
function drawMap(){
 map.clearRect(0,0,260,224);map.lineJoin='round';
 map.strokeStyle='#091936cc';map.lineWidth=18;map.stroke(mapPath);
 map.strokeStyle='#f6fbffed';map.lineWidth=9;map.stroke(mapPath);
 for(let i=3;i>=0;i--){
  const b=state.bikes[i];
  const [x,y]=mapCoords(point(state.track,b.d));
  map.beginPath();map.arc(x,y,i?10:14,0,2*Math.PI);
  map.fillStyle=colors[b.id];map.fill();
  map.lineWidth=i?3:6;map.strokeStyle=i?'#0b2147':'white';map.stroke();
 }
}
function showToast(text,seconds=1.35){
 $('toast').textContent=text;$('toast').hidden=false;toastUntil=state.time+seconds;
}
function updateHUD(){
 const s=state,b=s.bikes[0],rank=position(s);
 const lap=Math.min(s.laps,Math.max(1,Math.floor(b.d/tracks[s.track].length)+1));
 const key=[rank,lap,b.item,s.phase,s.laps].join();
 if(scoreKey!==key){
  scoreKey=key;
  $('play').classList.toggle('launch',s.phase==='countdown');
  $('place').innerHTML=rank+'<small>'+ordinal(rank).slice(1)+'</small>';
  $('lap').textContent='Lap '+lap+' / '+s.laps;
  const title=items[b.item]||'Item';
  $('item').innerHTML=icon(b.item||'box')+'<span>'+title+'</span>';
  $('item').classList.toggle('armed',!!b.item);
  $('item').setAttribute('aria-label',b.item?'Use '+title:'Item slot empty');
 }
 $('clock').textContent=timeLabel(s.time);
 $('speed').textContent=Math.round(b.speed*3.6);
 $('play').classList.toggle('boosting',!!b.boost);
 $('boost').classList.toggle('charging',!!b.cooldown);
 $('boost').style.setProperty('--charge',(1-b.cooldown/12)*100+'%');
 $('boost').querySelector('span').textContent=b.cooldown?Math.ceil(b.cooldown)+'s':'Boost';
 $('signal').hidden=s.phase!=='countdown'&&s.time>.8;
 $('signal').textContent=s.phase==='countdown'?Math.ceil(s.countdown):'GO!';
 if(s.phase==='countdown')showToast('Hold Gas to launch',.02);
 else if(s.time>=toastUntil){
  $('toast').hidden=!b.offroad;
  if(b.offroad)$('toast').textContent='Steer back onto the track';
 }
 drawMap();
}
function cue(e){
 if(e.i!==undefined&&e.i!==0&&e.j!==0)return;
 switch(e.type){
  case 'count':case 'go':case 'boost':case 'bump':sound(e.type);break;
  case 'lap':showToast(e.lap===state.laps?'Final lap!':'Lap '+e.lap);sound('bonus');break;
  case 'pickup':showToast(items[e.item]+' ready');sound('pair');break;
  case 'star':showToast('Shield on');sound('bonus');break;
  case 'pulse':showToast('Pulse!');sound('pulse');break;
  case 'slick':showToast('Slick dropped');sound('tick');break;
  case 'hit':showToast('Slowed down!',.8);sound('error');break;
  case 'block':showToast('Blocked!',.9);sound('tick',4);break;
  case 'recharged':sound('tick',5);break;
 }
}

const keys=new Set(),touches=new Map(),overBoost=new Set();
let boost=false,use=false;
const pressed=id=>Array.from(touches.values()).includes(id);
function controls(){
 const down=(id,k1,k2)=>pressed(id)||keys.has(k1)||keys.has(k2);
 const left=down('left','ArrowLeft','KeyA'),right=down('right','ArrowRight','KeyD');
 const gas=down('gas','ArrowUp','KeyW');
 for(const [id,value] of Object.entries({gas,left,right}))$(id).classList.toggle('held',value);
 return {gas,steer:Number(right)-Number(left),boost,use};
}
function clear(){keys.clear();touches.clear();overBoost.clear();boost=use=false;controls();}
function down(e){
 if(!playing||ui.open||e.button!==0)return;
 const id=e.target.closest('button')?.id;
 if(!id)return;
 e.preventDefault();$('controls').setPointerCapture(e.pointerId);
 touches.set(e.pointerId,id);
 if(id==='boost')boost=true;
 if(id==='item')use=true;
 controls();
}
$('controls').onpointerdown=down;
$('controls').onpointermove=e=>{
 const id=touches.get(e.pointerId);
 if(id==='gas'){
  // Two thumbs suffice. Keep accelerating when the throttle thumb slides up.
  const rect=$('boost').getBoundingClientRect();
  const inside=Math.hypot(e.clientX-rect.x-rect.width/2,e.clientY-rect.y-rect.height/2)<=rect.width*.55;
  if(inside&&!overBoost.has(e.pointerId))boost=true;
  if(inside)overBoost.add(e.pointerId);else overBoost.delete(e.pointerId);
 }
 if(id==='left'||id==='right'){
  const rect=$('steering').getBoundingClientRect();
  touches.set(e.pointerId,e.clientX<rect.x+rect.width*.5?'left':'right');
 }
};
for(const event of ['pointerup','pointercancel','lostpointercapture']){
 $('controls').addEventListener(event,e=>{touches.delete(e.pointerId);overBoost.delete(e.pointerId);controls();});
}
$('controls').addEventListener('contextmenu',e=>e.preventDefault());
for(const id of ['boost','item'])$(id).onclick=e=>{
 if(!e.detail&&playing&&!ui.open){if(id==='boost')boost=true;else use=true;}
};
document.addEventListener('keydown',e=>{
 if(ui.open||e.metaKey||e.altKey||e.ctrlKey)return;
 if(!playing){
  if(e.code==='ArrowLeft'||e.code==='ArrowRight'){e.preventDefault();changeRider(e.code==='ArrowLeft'?-1:1);}
  else if(e.code==='Enter'&&e.target===document.body)$('race').click();
  return;
 }
 if(e.code==='Escape'||e.code==='KeyP'){e.preventDefault();if(!e.repeat)pause();return;}
 if(!['ArrowLeft','ArrowRight','ArrowUp','KeyW','KeyA','KeyD','Space','KeyE'].includes(e.code))return;
 e.preventDefault();keys.add(e.code);
 if(!e.repeat&&e.code==='Space')boost=true;
 if(!e.repeat&&e.code==='KeyE')use=true;
});
document.addEventListener('keyup',e=>keys.delete(e.code));

function request(){
 if(view&&!frame&&!document.hidden)frame=requestAnimationFrame(draw);
}
function draw(ms){
 frame=0;
 if(!view||document.hidden)return;
 const t=ms*.001;
 if(!playing){
  if(!stamp||reduced||t-stamp>=1/30){
   stamp=t;const box=$('turntable');
   view.preview(prefs.rider,reduced?0:t,box.clientWidth,box.clientHeight);
  }
  if(!reduced&&!ui.open)request();
  return;
 }
 const s=state;
 if(!ui.open&&stamp){
  const events=step(s,Math.min(.12,t-stamp),controls());
  boost=use=false;
  for(const event of events)cue(event);
  motor(s.bikes[0]);
  if(s.time-lastSave>=2||events.some(e=>e.type==='lap'||e.type==='pickup')){
   lastSave=s.time;save();
  }
 }
 stamp=t;
 const road=$('road');
 view.race(s,t,road.clientWidth,road.clientHeight);
 updateHUD();
 if(s.phase==='finish'){finish();return;}
 if(!ui.open)request();
}
function start(resume=false){
 if(!view)return;
 if(!resume)state=create(prefs);
 prefs=settings(state);
 clear();stamp=0;lastSave=-1;toastUntil=0;scoreKey='';
 $('toast').hidden=true;
 $('garage').hidden=true;$('play').hidden=false;
 $('road').append(canvas);canvas.setAttribute('aria-label','Motor Racers on '+tracks[state.track].name);
 playing=true;
 view.start(state);prepareMap();updateHUD();save();request();
 if(!resume)sound('count');
}
function resume(){clear();stamp=0;request();}
function garage(){
 stopMotor();clear();state=null;playing=false;stamp=0;
 $('turntable').append(canvas);canvas.setAttribute('aria-label','Motorcycle preview');
 $('play').hidden=true;$('garage').hidden=false;
 refresh();
}
function pause(){
 if(!playing||ui.open||state.phase==='finish')return;
 stopMotor();clear();save();
 const b=state.bikes[0];
 const extras=[['How to race',()=>help(pause)]];
 if(audio?.enabled())extras.push([muted?'Turn on sound':'Mute sound',()=>{
  muted=!muted;audioUI();sound('tick');pause();
 }]);
 extras.push(['Restart race',()=>start()],['Change setup',garage]);
 panel('Race paused','<p class="times">'+tracks[state.track].name+' · '+timeLabel(state.time)+'</p><p>'+names[b.id]+' · Gear '+state.gear+' · '+$('lap').textContent+'</p>',
  'Resume',resume,extras);
}
function finish(){
 if(ui.open)return;
 stopMotor();clear();
 const s=state,rank=position(s),id=courseKey(s),newBest=!best[id]||best[id]>s.time;
 if(newBest)best[id]=s.time;
 save();sound(rank===1?'win':'bonus');
 let detail='<p class="times">'+timeLabel(s.time)+(newBest?' · New best!':'')+'</p>';
 const order=s.bikes.map((b,i)=>({b,i,place:position(s,i)})).sort((a,b)=>a.place-b.place);
 for(const {b,i,place} of order){
  const gap=Math.max(1,Math.round(tracks[s.track].length*s.laps-b.d));
  detail+='<div class="result '+(i?'':'me')+'"><b>'+ordinal(place)+'</b>'+names[b.id]+(i?'':' (you)')+'<span>'+(b.finish===null?gap+' m left':timeLabel(b.finish))+'</span></div>';
 }
 panel(rank===1?'You won!':ordinal(rank)+' place',detail,'Race again',()=>start(),[['Change setup',garage]]);
 cancel=garage;
}
$('pause').onclick=pause;
$('race').onclick=()=>start();
function suspend(){
 if(playing&&!ui.open)pause();
 stopMotor();clear();save();stamp=0;
}
addEventListener('pagehide',suspend);
addEventListener('blur',suspend);
document.addEventListener('visibilitychange',()=>document.hidden?suspend():request());
addEventListener('pageshow',request);
addEventListener('resize',()=>{stamp=0;request();});
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();suspend();});
canvas.addEventListener('webglcontextrestored',()=>location.reload());
function boot(){
 refresh();
 try{view=createView(canvas);}
 catch{
  $('race').disabled=true;$('failure').hidden=false;
  $('failure').textContent='Motor Racers needs WebGL 2. Try reopening the game with hardware acceleration enabled.';return;
 }
 request();
 if(state){
  panel('Race in progress','<p class="times">'+tracks[state.track].name+'</p><p>'+names[state.rider]+' · Gear '+state.gear+' · '+state.laps+' laps</p>',
   'Continue race',()=>start(true),[['New race',garage]]);
 }
}
ui.addEventListener('close',request);
boot();
