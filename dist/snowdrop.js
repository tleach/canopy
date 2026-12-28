import {WIDTH,HEIGHT,AIM_Y,RADII,NAMES,create,restore,aim,drop,step,usePower} from './snowdrop-engine.js';
import {drawPiece} from './snowdrop-art.js';

const $ = id=>document.getElementById(id);
const board=$('board'), ctx=board.getContext('2d'), panel=$('panel');
const KEY='canopy.snowdrop.v1', W=344,H=464, X=12,Y=84;
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let game, muted=false, choosing=false, selected=null, pointer=null;
let elapsed=0, lastTime=0, wakeTimer, frame=0, reminder, mode, effects=[], hint=false;
try{
  const data=JSON.parse(localStorage.getItem(KEY));
  game=restore(data?.game);
  muted=data?.muted===true;
}catch{}
game ||= create();

function notify(message){
  clearTimeout(reminder);
  $('notice').textContent=message;
  $('notice').hidden=false;
  reminder=setTimeout(()=>{ $('notice').hidden=true; },2200);
}
let warned=false;
function save(){
  try{localStorage.setItem(KEY,JSON.stringify({game,muted}));}
  catch{if(!warned){warned=true;notify('Storage unavailable. This round won’t be saved.');}}
}
const sound=globalThis.canopySound;
function play(event,tier=0){if(!muted) sound?.play(event,tier);}
function updateSound(){
  $('sound').setAttribute('aria-pressed',String(!muted && sound?.enabled()!==false));
}
$('sound').onclick=()=>{
  if(sound?.enabled()===false) return notify('Turn on Game sounds in library settings.');
  muted=!muted;
  save();updateSound();play('tick');
};
sound?.onChange(updateSound);
updateSound();

// Paint the vector characters once per expression. The board moves and rotates
// only small bitmaps while gravity, contact and chain reactions are running.
const sprites=new Map();
function sprite(tier,blink){
  const key=tier+(blink?NAMES.length:0);
  if(!sprites.has(key)){
    const c=document.createElement('canvas'), size=Math.ceil(Math.max(28,RADII[tier])*4);
    c.width=c.height=size*2;
    drawPiece(c.getContext('2d'),tier,size,size,size/1.26,0,blink);
    sprites.set(key,c);
  }
  return sprites.get(key);
}
function icon(canvas,tier){
  canvas.width=canvas.height=144;
  canvas.getContext('2d').drawImage(sprite(tier,false),-5,-5,154,154);
}
icon($('santa'),10);
NAMES.forEach((name,tier)=>{
  const c=document.createElement('canvas');
  icon(c,tier);c.setAttribute('aria-hidden','true');
  $('order').append(c);
});
$('order').setAttribute('aria-label','Merge order, '+NAMES.join(', '));

function refresh(){
  for(const key of ['score','best','santas']) $(key).textContent=game[key].toLocaleString('en-GB');
  icon($('preview'),game.next);
  $('preview').setAttribute('aria-label','Next piece, '+NAMES[game.next]);
  for(const key of ['frost','star']){
    const charge=Math.floor(game[key]*100);
    const el=$(key);
    el.style.setProperty('--remaining',(100-charge)+'%');
    el.classList.toggle('ready',charge===100);
    el.setAttribute('aria-label',(key==='star'?'Star':'Frost')+(charge===100?' ready':', '+charge+'% charged'));
  }
  $('star').setAttribute('aria-pressed',String(choosing));
  const prompt=game.over?'':choosing?'Tap a friend to upgrade':game.danger>0?'Clear the rim!':
    !game.turns && !hint?'Drag to aim · Release to drop':'';
  if($('tip').textContent!==prompt) $('tip').textContent=prompt;
  $('tip').classList.toggle('alert',game.danger>0);
  board.setAttribute('aria-label',NAMES[game.current]+' at '+Math.round(game.x/WIDTH*100)+'%. '+
    (choosing?'Use arrow keys to select a friend and Space to upgrade.':'Drag and release or use the arrow keys to aim and Space to drop.'));
  requestDraw();
}
function cancelPower(){
  choosing=false;
  selected=null;
}
function release(){
  if(!choosing && !panel.open && !game.over){
    const tier=game.current, wasAsleep=game.sleeping;
    if(drop(game)){
      if(wasAsleep)lastTime=0;
      play('drop',tier);
      hint=true;
      save();refresh();
    }
  }
}
function upgrade(id){
  const before=game.score;
  if(!usePower(game,'star',id)) return notify('Choose a piece smaller than Santa.');
  const b=game.bodies.find(p=>p.id===id);
  burst(b,game.score-before);
  cancelPower();
  play('bonus');save();refresh();
}
$('star').onclick=()=>{
  if(game.over || pointer!==null) return;
  if(choosing){cancelPower();refresh();return;}
  if(game.star<1) return notify('Star · '+Math.floor(100*game.star)+'% charged. Merge pairs to fill it.');
  selected=game.bodies.find(p=>p.tier<10)?.id;
  if(!selected) return notify('Star needs a piece smaller than Santa.');
  choosing=true;play('tick',4);refresh();
  board.focus({preventScroll:true});
};
$('frost').onclick=()=>{
  if(game.over || pointer!==null) return;
  if(game.frost<1) return notify('Frost · '+Math.floor(100*game.frost)+'% charged. Merge pairs to fill it.');
  const frozen=game.bodies.filter(b=>b.tier<2);
  if(!usePower(game,'frost')) return notify('No berries or acorns to clear yet.');
  for(const b of frozen) burst(b,0,true);
  cancelPower();play('bonus');save();refresh();
  board.focus({preventScroll:true});
};

// World coordinates stay fixed during rotation, browser zoom and safe-area changes.
function position(e){
  const rect=board.getBoundingClientRect();
  return {x:(e.clientX-rect.left)*W/rect.width-X,y:(e.clientY-rect.top)*H/rect.height-Y};
}
function move(e){
  const {x,y}=position(e);
  if(choosing){
    let best=Infinity;
    selected=null;
    for(const b of game.bodies){
      const d=Math.hypot(x-b.x,y-b.y);
      if(b.tier<10 && d<=Math.max(18,RADII[b.tier]) && d<best){
        best=d;selected=b.id;
      }
    }
  }else aim(game,x);
  requestDraw();
}
board.addEventListener('pointerdown',e=>{
  if(panel.open || game.over || pointer!==null || e.button!==0) return;
  pointer=e.pointerId;
  board.setPointerCapture(pointer);
  hint=true;move(e);refresh();
});
board.addEventListener('pointermove',e=>{
  if(!panel.open && !game.over && (e.pointerId===pointer || pointer===null && e.pointerType==='mouse')) move(e);
});
function cancel(){pointer=null;hint=false;refresh();}
board.addEventListener('pointerup',e=>{
  if(e.pointerId!==pointer) return;
  pointer=null;
  move(e);
  if(choosing){
    if(selected!==null) upgrade(selected);
  }else release();
});
for(const event of ['pointercancel','lostpointercapture']){
  board.addEventListener(event,e=>{if(e.pointerId===pointer)cancel();});
}
window.addEventListener('keydown',e=>{
  if(panel.open || game.over || e.altKey || e.ctrlKey || e.metaKey || pointer!==null) return;
  if(e.key==='Escape'){
    if(choosing){cancelPower();refresh();}else showPanel('help');
    return;
  }
  if(e.target.closest?.('button,a')) return;
  if(['ArrowLeft','ArrowRight'].includes(e.key)){
    e.preventDefault();
    const dir=e.key==='ArrowLeft'?-1:1;
    if(choosing){
      const ids=game.bodies.filter(b=>b.tier<10).sort((a,b)=>a.x-b.x).map(b=>b.id);
      selected=ids[(ids.indexOf(selected)+dir+ids.length)%ids.length];
    }else aim(game,game.x+dir*(e.shiftKey?2:9));
    hint=true;refresh();
  }else if(e.key===' ' || e.key==='Enter'){
    e.preventDefault();
    if(e.repeat) return;
    if(choosing) upgrade(selected);
    else release();
  }
});

function showPanel(view){
  mode=view;
  pointer=null;
  cancelPower();save();
  lastTime=0;
  $('rules').hidden=view!=='help';
  $('summary').hidden=view==='help';
  $('heading').textContent=view==='over'?'Snowed in!':view==='reset'?'Start a new round?':'How to play';
  $('summary').textContent=view==='reset'?'This clears the current pile. Your best score stays.':
    game.score.toLocaleString('en-GB')+' points · '+game.santas+' Santa'+(game.santas===1?'':'s')+
    ' · Best '+game.best.toLocaleString('en-GB');
  $('reset').hidden=view==='over';
  $('reset').textContent=view==='reset'?'Start over':'Restart';
  $('resume').textContent=view==='over'?'Play again':view==='reset'?'Keep playing':'Resume';
  if(!panel.open)panel.showModal();
  $('resume').focus();
}
function closePanel(reset){
  if(reset){
    const best=game.best;
    game=create();game.best=best;
    effects=[];hint=false;
    save();play('tick');
  }
  panel.close();lastTime=0;refresh();
  board.focus({preventScroll:true});
}
$('help').onclick=()=>showPanel('help');
$('reset').onclick=()=>mode==='reset'?closePanel(true):showPanel('reset');
$('resume').onclick=()=>closePanel(mode==='over');
panel.addEventListener('cancel',e=>{e.preventDefault();if(!game.over)closePanel(false);});
function suspend(){
  if(pointer!==null)cancel();
  lastTime=0;save();
  if(frame){cancelAnimationFrame(frame);frame=0;}
  clearTimeout(wakeTimer);
}
window.addEventListener('pagehide',suspend);
window.addEventListener('pageshow',requestDraw);
document.addEventListener('visibilitychange',()=>document.hidden?suspend():requestDraw());
window.addEventListener('resize',()=>{if(pointer!==null)cancel();requestDraw();});

// A cached glass tank, with the rim left open for falling pieces.
const tank=document.createElement('canvas');
tank.width=board.width;tank.height=board.height;
function paintTank(c){
  c.setTransform(2,0,0,2,X*2,Y*2);
  const fill=c.createLinearGradient(0,0,0,HEIGHT);
  fill.addColorStop(0,'#0c889cd9');
  fill.addColorStop(.5,'#09879bef');
  fill.addColorStop(1,'#066483fa');
  c.fillStyle=fill;
  c.fillRect(0,0,WIDTH,HEIGHT);
  const edge=c.createLinearGradient(0,0,WIDTH,0);
  for(const [x,col] of [[0,'#89fbff77'],[.03,'#86ffff26'],[.15,'#2bf5ff0a'],[.86,'#e0ffff01'],[.96,'#21ffff0a'],[1,'#71ffff5a']]) edge.addColorStop(x,col);
  c.fillStyle=edge;c.fillRect(0,0,WIDTH,HEIGHT);
  for(let n=0;n<45;n++){
    c.fillStyle='#bdffff33';
    c.beginPath();c.arc((n*147.32)%WIDTH,(n*n*6.92)%HEIGHT,.55+n%4*.24,0,Math.PI*2);c.fill();
  }
  c.save();
  c.lineJoin='round';c.lineCap='round';
  c.beginPath();c.moveTo(-3,1);c.lineTo(-3,HEIGHT+3);c.lineTo(WIDTH+3,HEIGHT+3);c.lineTo(WIDTH+3,1);
  c.shadowColor='#093b7188';c.shadowBlur=10;c.shadowOffsetY=4;
  for(const [size,col] of [[10,'#33aaca'],[7,'#adfaff'],[4,'#fcffff']]){
    c.strokeStyle=col;c.lineWidth=size;c.stroke();
    c.shadowBlur=0;c.shadowOffsetY=0;c.shadowColor='transparent';
  }
  for(const x of [-3,WIDTH+3]){
    c.beginPath();c.ellipse(x,-1,7,4,0,0,Math.PI*2);c.fillStyle='#f6ffff';c.fill();
  }
  c.restore();
}
paintTank(tank.getContext('2d'));

function circle(x,y,r,fill){
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();
}
function burst(b,points,frost=false){
  effects.push({x:b.x,y:b.y,age:0,r:RADII[b.tier],points,frost});
}
function fireworks(e){
  const t=e.age/.8;
  const col=e.frost?'#adf9ff':'#ffea88';
  ctx.save();
  ctx.globalAlpha=Math.min(1,(1-t)*3);
  ctx.translate(e.x,e.y);
  if(!reduced){
    for(let i=0;i<12;i++){
      const a=i*Math.PI/6, dist=e.r*.7+Math.sin(t*1.6)*(25+14*(i%3));
      const x=Math.cos(a)*dist,y=Math.sin(a)*dist+22*t*t;
      ctx.save();ctx.translate(x,y);
      const r=(1-t)*6;
      ctx.beginPath();ctx.moveTo(0,-r*1.4);ctx.lineTo(r*.32,-r*.32);
      ctx.lineTo(r,0);ctx.lineTo(r*.32,r*.32);ctx.lineTo(0,r*1.4);
      ctx.lineTo(-r*.32,r*.32);ctx.lineTo(-r,0);ctx.lineTo(-r*.32,-r*.32);
      ctx.closePath();ctx.fillStyle=i%2?col:'#fff';ctx.fill();ctx.restore();
    }
  }
  if(e.points){
    const y=-e.r-5-(reduced?14:t*40),x=Math.max(22-e.x,Math.min(298-e.x,0));
    ctx.font='900 22px Outfit, sans-serif';ctx.textAlign='center';
    ctx.lineJoin='round';ctx.lineWidth=4;ctx.strokeStyle='#124361';
    ctx.strokeText('+'+e.points,x,y);ctx.fillStyle=col;
    ctx.fillText('+'+e.points,x,y);
  }
  ctx.restore();
}

function face(tier,x,y,angle,scale=1,blink=false){
  const half=RADII[tier]*1.26*scale;
  ctx.save();ctx.translate(x,y);ctx.rotate(angle);
  ctx.drawImage(sprite(tier,blink),-half,-half,half*2,half*2);
  ctx.restore();
}

function guide(){
  const {x,current}=game,r=RADII[current];
  let bottom=HEIGHT-r;
  for(const b of game.bodies){
    const dx=b.x-x,d=RADII[b.tier]+r;
    if(Math.abs(dx)<d) bottom=Math.min(bottom,b.y-Math.sqrt(d*d-dx*dx));
  }
  if(bottom>AIM_Y+2*r){
    for(let y=AIM_Y+r+6;y<bottom;y+=6)circle(x,y,1.35,'#ebffffdf');
    ctx.beginPath();ctx.arc(x,bottom,r-.8,0,2*Math.PI);
    ctx.strokeStyle='#c8ffff94';ctx.lineWidth=1.5;ctx.stroke();
  }
  face(current,x,AIM_Y,0,1,!reduced && elapsed%4.5>4.35);
}
function draw(){
  ctx.setTransform(1,0,0,1,0,0);
  ctx.clearRect(0,0,board.width,board.height);
  ctx.drawImage(tank,0,0);
  ctx.setTransform(2,0,0,2,X*2,Y*2);
  const danger=game.danger;
  ctx.save();ctx.beginPath();ctx.moveTo(2,.5);ctx.lineTo(WIDTH-2,.5);
  ctx.setLineDash([6,6]);ctx.strokeStyle=danger?'#ff8b89':'#dfffff75';
  ctx.lineWidth=danger?3:1.5;ctx.stroke();ctx.restore();
  if(danger){
    ctx.fillStyle='#fc6265';ctx.fillRect(0,-4,WIDTH*danger,5);
  }
  if(!game.cooldown && !game.over && !choosing)guide();
  for(const b of game.bodies){
    const r=RADII[b.tier];
    circle(b.x,b.y+2,r,'#02193840');
    if(choosing && b.tier<10){
      const on=b.id===selected;
      ctx.beginPath();ctx.arc(b.x,b.y,r+1,0,Math.PI*2);
      ctx.strokeStyle=on?'#feed70':'#fff6b675';ctx.lineWidth=on?5:2;ctx.stroke();
    }
    const pop=reduced?1:1+.105*Math.sin(Math.PI*b.grace/.16);
    const blink=!reduced && (elapsed+b.id*1.29)%5.1>4.96;
    face(b.tier,b.x,b.y,b.angle,pop,blink);
  }
  for(const e of effects) fireworks(e);
}

function requestDraw(){
  if(!frame && !document.hidden && !panel.open){
    clearTimeout(wakeTimer);
    frame=requestAnimationFrame(animate);
  }
}
function animate(now){
  frame=0;
  if(panel.open || document.hidden)return;
  const dt=lastTime?Math.min(.075,Math.max(0,(now-lastTime)/1000)):0;
  lastTime=now;elapsed=now/1000;
  const sleeping=game.sleeping, warning=game.danger>0;
  for(const e of effects)e.age+=dt;
  effects=effects.filter(e=>e.age<.8);
  const events=step(game,dt);
  for(const e of events){
    if(e.type==='merge'){
      burst(e,e.points);
      play(e.tier===10?'win':'merge',e.tier);
    }else if(e.type==='land') play('land',e.tier);
    else if(e.type==='over') play('error');
  }
  if(events.length || (game.danger>0)!==warning)refresh();
  if((game.sleeping && !sleeping) || events.some(e=>e.type==='merge'))save();
  draw();
  if(game.over){showPanel('over');return;}
  if(!game.sleeping || effects.length) requestDraw();
  else if(!reduced && !frame) wakeTimer=setTimeout(requestDraw,125);
}
refresh();
save();
