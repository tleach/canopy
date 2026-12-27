import {deal,apply,legal,finish,hints,won} from './engine.js';
import {checkOffline,checkForUpdate} from './offline.js';

const build=31;
const $ = id=>document.getElementById(id);
const table=$('board'), panel=$('modal'), sheet=$('sheet'), main=document.querySelector('main');
const symbols={
 sound:'<path d="M11 4 5.5 9H2.6v6h2.9l5.5 5zM15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
 mute:'<path d="M11 4 5.5 9H2.6v6h2.9l5.5 5zM16 9l6 6m0-6-6 6"/>',
 settings:'<circle cx="12" cy="12" r="3.3"/><path d="m9.5 4.1.6-2h3.8l.6 2 2.1.9 1.9-.9 2.7 2.7-.9 1.9.8 2.1 1.2.4v2.6l-1.6.6-.9 2.1.9 1.9-2.7 2.7-1.9-.9-2.1.9-.5 1.4h-3l-.6-1.8-2.1-.9-1.9.9-2.7-2.7.9-1.9-.8-2.1-1.6-.6v-3l1.6-.6.9-2.1-.9-1.9 2.7-2.7 1.9.9z" transform="translate(.48 .45) scale(.96)"/>',
 undo:'<path d="M4 10h10.5a5 5 0 0 1 0 10H11M9 4.5 3.5 10 9 15.5"/>',
 hint:'<path d="M9 17c0-3.5-4-3.5-4-8a7 7 0 1 1 14 0c0 4.5-4 4.5-4 8ZM10 21h4M9 9a3 3 0 0 1 2-3"/>',
 new:'<path d="m6 18-2 .5a1.6 1.6 0 0 1-2-1.4L.8 6.7a1.6 1.6 0 0 1 1.4-1.9l9.1-1.6a1.6 1.6 0 0 1 1.8 1.2l.3 1.2"/><g transform="rotate(10 14 14)"><rect x="8" y="6" width="13.2" height="16" rx="1.8"/><path d="M12 14h5.2m-2.6-2.6v5.2"/></g>',
 close:'<path d="m6 6 12 12M18 6 6 18"/>',
 help:'<circle cx="12" cy="12" r="9.5"/><path d="M9 9a3 3 0 1 1 4.7 2.5c-1.3.8-1.7 1.1-1.7 2.5m0 3v.1"/>',
 recycle:'<path d="M20 6v5h-5m5-.5a8 8 0 1 0-.8 5"/>',
 stats:'<path d="M4 19V9m8 10V4m8 15v-7"/>',
 info:'<circle cx="12" cy="12" r="9.5"/><path d="M12 11v6m0-10v.1"/>'
};
const icon=k=>'<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+symbols[k]+'</svg>';
for(const k of ['settings','close','undo','hint','new']) $(k).insertAdjacentHTML('afterbegin',icon(k));
for(let i=0;i<27;i++){
 const a=document.createElement('i');
 a.style.cssText='left:'+Math.random()*100+'%;top:'+(50+Math.random()*47)+'%;width:'+(1+Math.random()*2)+'px;aspect-ratio:1;animation-delay:-'+Math.random()*16+'s';
 $('fireflies').appendChild(a);
}
const pips=[
 'M50 1C39 19 5 37 5 60a24 24 0 0 0 42 17q-2 14-14 21h34Q55 91 53 77a24 24 0 0 0 42-17C95 37 61 19 50 1Z',
 'M50 97C39 78 3 54 3 29 3-2 39-2 50 19 61-2 97-2 97 29 97 54 61 78 50 97Z',
 'M50 2C23 2 19 33 37 46 12 36-4 58 6 76c8 14 29 14 41-2q-3 17-15 24h36Q56 91 53 74c12 16 33 16 41 2 10-18-6-40-31-30C81 33 77 2 50 2Z',
 'M50 0Q67 27 91 50 67 73 50 100 33 73 9 50 33 27 50 0Z'
];
const suits=['spades','hearts','clubs','diamonds'],suit=c=>Math.floor(c/13), ranks='A 2 3 4 5 6 7 8 9 10 J Q K'.split(' ');
const suitSVG=i=>'<svg width="100" height="100" viewBox="0 0 100 100" aria-hidden="true"><path fill="currentColor" d="'+pips[i]+'"/></svg>';
const name=c=>({A:'Ace',J:'Jack',Q:'Queen',K:'King'}[ranks[c%13]]||ranks[c%13])+' of '+suits[suit(c)];
const short=c=>ranks[c%13]+'♠♥♣♦'[suit(c)];
const pile=k=>k==='w'?state.waste:k==='s'?state.stock:k[0]==='f'?state.home[+k[1]]:state.tab[+k[1]];
const columns=Array.from({length:7},(_,i)=>'t'+i);
const storageKey='canopy.game.v1';
const read=()=>{try{return JSON.parse(localStorage.getItem(storageKey))}catch{return null}};
const saved=read();
let state=saved?.state||deal(15793,1), history=saved?.history||[], elapsed=saved?.elapsed||0;
let prefs={sound:true,haptics:true,left:false,plain:false,...saved?.prefs}, record=saved?.record||{wins:0,played:0,best:0,fewest:0};
let started=saved?.started||false, lastTick=0, automatic=false, plan=null, drag=null, hintCount=0, timer, activeHint=null, nocache=false;
let offline='Checking offline access…', canPlayOffline=false;
const fmt=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0');
function tick(){
 const t=performance.now();
 if(lastTick) elapsed+=(t-lastTick)/1000;
 lastTick=started&&!document.hidden&&!panel.open&&!won(state)?t:0;
 $('time').textContent=fmt(elapsed);
}
function save(){
 try{localStorage.setItem(storageKey,JSON.stringify({state,history,prefs,record,elapsed,started}))}
 catch{if(!nocache) status('Storage unavailable. This game may not be saved.',4800);nocache=true}
}
setInterval(tick,500);
setInterval(()=>{if(lastTick)save()},15000);
document.addEventListener('visibilitychange',()=>{cancelDrag();tick();save()});
window.addEventListener('pagehide',()=>{tick();save()});
window.addEventListener('pageshow',tick);
const vibrates=typeof globalThis.navigator?.vibrate==='function';
const nativeSwitch=!vibrates&&globalThis.navigator?.maxTouchPoints>0&&'switch' in document.createElement('input');
const nativeTaps=()=>nativeSwitch&&prefs.haptics&&!automatic;
function pulse(){
 if(!vibrates||!prefs.haptics||automatic)return;
 try{navigator.vibrate(20)}catch{ /* Device vibration is optional. */ }
}
// Safari only provides the native switch tick on a real user activation.
// The card itself is the switch label. Let the browser perform its default
// action before changing the board. Never generate a synthetic click.
function bindSwitch(label,action){
 const control=document.createElement('input');
 control.type='checkbox';
 control.setAttribute('switch','');
 control.className='tapSwitch';
 control.tabIndex=-1;
 control.setAttribute('aria-hidden','true');
 label.append(control);
 label.tabIndex=0;
 label.setAttribute('role','button');
 label.onkeydown=ev=>{
  if(ev.key!==' '&&ev.key!=='Enter')return;
  ev.preventDefault();
  if(!ev.repeat)action();
 };
 control.onchange=action;
 label.onclick=ev=>{if(label.suppressTap||automatic)ev.preventDefault()};
}
if(nativeSwitch){
 $('nativeUndo').insertAdjacentHTML('afterbegin',icon('undo'));
 bindSwitch($('nativeUndo'),undo);
}
const soundAllowed=()=>globalThis.canopySound?.enabled()!==false;
function chime(type){
 if(!prefs.sound)return;
 try{
  const audio=globalThis.canopySound?.context();
  if(!audio)return;
  const notes={move:[360],draw:[248],undo:[305,225],home:[530,796],hint:[622],win:[392,494,587,784,988],deal:[294,370,440]}[type];
  notes.forEach((f,i)=>{
   const tone=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime+i*(type==='win'?.13:.052),end=t+(notes.length===1?.105:.29);
   tone.frequency.value=f;tone.frequency.exponentialRampToValueAtTime(f*(notes.length===1?.66:1),end);
   gain.gain.setValueAtTime(.0001,t);gain.gain.exponentialRampToValueAtTime(.064,t+.006);gain.gain.exponentialRampToValueAtTime(.0001,end);
   tone.connect(gain);gain.connect(audio.destination);tone.start(t);tone.stop(end);
  });
 }catch{}
}
const cards=Array.from({length:52},(_,c)=>{
 const corner='<b>'+ranks[c%13]+'</b>'+suitSVG(suit(c)), court=['jack','queen','king'][c%13-10];
 const middle=court?'<img class="royal" alt="" src="./'+court+'.svg">':suitSVG(suit(c)).replace('<svg ','<svg class="big" ');
 return '<span class="corner">'+corner+'</span>'+middle+'<span class="corner bottom">'+corner+'</span>';
});
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let cw,ch,gap,tabY,cardMap=new Map(), cardPositions=new Map(), slots={};
function resize(){
 const style=getComputedStyle(main);
 const width=main.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight);
 const wide=matchMedia('(max-height:510px) and (orientation:landscape)').matches;
 const mobile=matchMedia('(max-width:670px)').matches;
 main.style.display=wide?'grid':'flex';
 const h=wide?main.clientHeight-parseFloat(style.paddingTop)-parseFloat(style.paddingBottom):table.clientHeight;
 const limit=wide?width-184:width;
 gap=Math.max(4,Math.min(18,limit*.015,h*.024));
 const f=mobile?1.52:1.415;
 cw=Math.min(153,(limit-6*gap)/7,h/(wide?4.8:5.05));
 ch=cw*f;
 tabY=ch+(wide?12:Math.max(23,Math.min(cw*.36,h*.067)));
 const tableW=7*cw+6*gap;
 for(const [k,v] of Object.entries({cw,ch,tableW,radius:Math.min(12,cw*.087)}))main.style.setProperty('--'+k,v+'px');
}
const xpos=i=>(cw+gap)*i;
const px=n=>n+'px';
function element(cls,key,x,y,z,label,html,enabled,index){
 const useSwitch=enabled&&nativeTaps()&&!!tapMove(key,index);
 const el=document.createElement(useSwitch?'label':enabled?'button':'div');
 el.className=cls;
 el.dataset.pile=key;
 el.style.cssText='left:'+px(x)+';top:'+px(y)+';z-index:'+z;
 if(label)el.setAttribute('aria-label',label);
 else el.setAttribute('aria-hidden','true');
 el.innerHTML=html||'';
 if(useSwitch)bindSwitch(el,()=>{
  if(el.isConnected&&!el.suppressTap)tap(key,index,el.suggestion);
 });
 table.append(el);return el;
}
function slot(key,type,x,y,label,html=''){
 const e=element('slot '+type,key,x,y,0,label,html,key==='s'&&!state.stock.length&&state.waste.length>0);
 slots[key]=e;
}
function showCard(key,index,x,y,z,hidden=false,extra=''){
 const c=pile(key)[index],interactive=key==='s'||(!hidden&&(key[0]==='t'||index===pile(key).length-1));
 const where=key[0]==='t'?', column '+(+key[1]+1):key==='w'?', waste':', foundation';
 const label=key==='s'?'Draw '+state.draw+', '+state.stock.length+' left':interactive?name(c)+where:'';
 const content=key==='s'?'<span class="count">'+state.stock.length+'</span>':hidden?'':cards[c];
 const e=element('card '+(hidden?'back':suit(c)%2?'red':'')+extra,key,x,y,z,label,content,interactive,index);
 e.dataset.i=index;e.dataset.id=c;
 cardMap.set(c,e);
 cardPositions.set(c,{x,y,hidden});
}
function updateButtons(){
 $('moves').textContent=state.moves;
 $('undo').disabled=!history.length||automatic||won(state);
 $('undo').hidden=!!nativeTaps()&&!$('undo').disabled;
 $('nativeUndo').hidden=!$('undo').hidden;
 $('hint').disabled=automatic||won(state);
 $('new').disabled=automatic;
 $('settings').disabled=automatic;
 $('finish').hidden=automatic||!plan?.length;
 const audible=soundAllowed()&&prefs.sound;
 $('sound').innerHTML=icon(audible?'sound':'mute');
 $('sound').setAttribute('aria-pressed',audible);
 $('sound').title=!soundAllowed()?'Muted in Canopy settings':audible?'Mute sound':'Enable sound';
 $('sound').setAttribute('aria-label',soundAllowed()?'Card sounds':'Card sounds muted in Canopy settings');
 document.body.classList.toggle('plain',prefs.plain);
}
function paint(anim=false,fresh=false){
 // Keep board coordinates, including fractional pixels. Detached cards no
 // longer have layout boxes, so their DOM offsets would all read as zero.
 const previous=cardPositions;
 cardPositions=new Map();cardMap=new Map();
 table.replaceChildren();slots={};
 const x=prefs.left?6:0, w=prefs.left?5:1;
 const deck={x:xpos(x),y:0,hidden:true};
 // Draw-three cards can come from below the visible top of the deck.
 for(const c of state.stock)cardPositions.set(c,deck);
 slot('s','stock',xpos(x),0,state.waste.length?'Recycle waste':'',state.stock.length||!state.waste.length?'':icon('recycle'));
 slot('w','waste',xpos(w),0,'');
 if(state.stock.length)showCard('s',state.stock.length-1,xpos(x),0,3,true,state.stock.length>1?' stack':'');
 const visible=Math.min(state.waste.length,state.draw===3?3:1);
 for(let i=0;i<visible;i++){
  const fan=(prefs.left?-1:1)*cw*.36*i;
  showCard('w',state.waste.length-visible+i,xpos(w)+fan,0,4+i);
 }
 state.home.forEach((f,i)=>{
  const left=xpos((prefs.left?0:3)+i);
  slot('f'+i,'home',left,0,suits[i]+' foundation',suitSVG(i));
  if(f.length)showCard('f'+i,f.length-1,left,0,3);
 });
 const available=table.clientHeight-tabY-ch-12;
 state.tab.forEach((t,i)=>{
  const hidden=state.up[i],up=Math.max(0,t.length-hidden-1);
  const desiredFace=Math.max(cw*(innerWidth<=670?.48:.322),22);
  let dy=Math.max(4,Math.min(cw*.28,Math.max(16,available/9),(available-up*desiredFace)/Math.max(hidden,1)));
  if(cw<70)dy=Math.max(4,Math.min(available/Math.max(1,hidden),cw*.39,(available-up*desiredFace)/Math.max(hidden,1)));
  const face=Math.min(desiredFace,(available-hidden*dy)/Math.max(1,up));
  slot('t'+i,'tableau',xpos(i),tabY,'Empty column '+(i+1));
  t.forEach((c,j)=>showCard('t'+i,j,xpos(i),tabY+Math.min(j,hidden)*dy+Math.max(0,j-hidden)*face,2+j,j<hidden));
 });
 if((anim||fresh)&&!reduced.matches){
  for(const [id,e] of cardMap){
   const k=e.dataset.pile, end=cardPositions.get(id);
   const start=fresh?deck:previous.get(id);
   if(!start)continue;
   const dx=start.x-end.x,dy=start.y-end.y;
   if(dx||dy){
    const delay=fresh?(+k[1]+Number(e.dataset.i))*23:0;
    const transform='translate('+px(dx)+','+px(dy)+')';
    e.animate([{transform,zIndex:60+(+e.style.zIndex)},{transform:'translate(0,0)',zIndex:60+(+e.style.zIndex)}],
     {duration:automatic?90:fresh?290:175,easing:'cubic-bezier(.22,.74,.34,1)',delay,fill:'backwards'});
   }else if(start.hidden&&!end.hidden){
    e.animate([{transform:'scaleX(.15)'},{transform:'scaleX(1)'}],{duration:180,easing:'ease-out'});
   }
  }
 }
 if(!automatic)plan=finish(state);
 updateButtons();
}
function layout(){
 cancelDrag();resize();paint();
}
let raf;
window.addEventListener('resize',()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(layout)});
function clear(){
 activeHint=null;
 clearTimeout(timer);
 $('message').textContent='';
 table.querySelectorAll('.lit,.target').forEach(e=>e.classList.remove('lit','target'));
}
function status(text,time=2800){
 clearTimeout(timer);$('message').textContent=text;
 timer=setTimeout(clear,time);
}
function topEl(k){return cardMap.get(pile(k).at(-1))||slots[k]}
function hint(){
 if(automatic||panel.open||won(state))return;
 clear();chime('hint');
 const list=hints(state);
 if(!list.length){status('No hint found. Try undoing a move.',3400);return}
 const m=list[hintCount++%list.length], {from,to}=m;
 activeHint=m;
 if(from==='s'){
  topEl(from).classList.add('lit');
  status(state.stock.length?'Draw from the deck':'Turn the waste pile over');return;
 }
 const current=pile(from)[m.index??pile(from).length-1];
 cardMap.get(current).classList.add('lit');
 const label=to[0]==='f'?'the '+suits[+to[1]]+' foundation':pile(to).length?short(pile(to).at(-1)):'the empty column';
 topEl(to).classList.add('target');
 status('Move '+short(current)+' to '+label,3800);
}
function step(m,animate=true){
 const next=apply(state,m);
 if(!next)return false;
 pulse();
 clear();hintCount=0;
 history.push(state);
 if(!started){started=true;record.played++}
 tick();state=next;tick();paint(animate);
 if(won(state)){
  record.wins++;
  record.best=Math.min(record.best||Infinity,Math.max(1,Math.floor(elapsed)));
  record.fewest=Math.min(record.fewest||Infinity,state.moves);
  history=[];chime('win');openSheet('win');
 }else if(!automatic||m.from!=='s')chime(m.from==='s'?'draw':m.to.startsWith('f')?'home':'move');
 save();
 return true;
}
function undo(){
 if(automatic||won(state)||!history.length||panel.open)return;
 pulse();
 cancelDrag();clear();hintCount=0;
 state=history.pop();tick();paint(true);save();chime('undo');
}
function tapMove(key,i,suggested){
 if(key==='s')return {from:key};
 const c=pile(key)[i];
 if(c===undefined)return;
 if(suggested?.from===key&&i===(suggested.index??pile(key).length-1)&&legal(state,suggested))return suggested;
 const toHome='f'+suit(c);
 const targets=key[0]==='f'?columns:[toHome,...columns];
 return targets.map(to=>({from:key,to,index:i})).find(m=>legal(state,m));
}
function tap(key,i,suggested=activeHint){
 if(automatic||panel.open||won(state))return;
 const move=tapMove(key,i,suggested);
 if(move){step(move);return}
 const c=pile(key)[i];
 if(c===undefined)return;
 clear();
 const e=cardMap.get(c);
 if(e&&!reduced.matches)e.animate([{transform:'translateX(0)'},{transform:'translateX(-4px)'},{transform:'translateX(4px)'},{transform:'translateX(0)'}],{duration:185});
 status('No move for '+short(c),1250);
}
$('finish').onclick=async()=>{
 if(!plan?.length||automatic)return;
 automatic=true;
 const actions=plan;
 for(const m of actions){
  if(!step(m))break;
  if(!reduced.matches)await new Promise(r=>setTimeout(r,Math.min(128,4600/actions.length)));
 }
 automatic=false;paint();
};
function cancelDrag(){
 if(!drag)return;
 const d=drag;drag=null;
 for(const e of d.els){e.classList.remove('held');e.style.removeProperty('transform');e.style.zIndex=e.dataset.z}
 if(table.hasPointerCapture(d.pointerId))table.releasePointerCapture(d.pointerId);
 clear();
}
function targetAt(ev){
 const dx=ev.clientX-drag.x,dy=ev.clientY-drag.y;
 const x=drag.rect.left+dx+cw/2,y=drag.rect.top+dy+ch/2;
 let best=Infinity,dest=null;
 for(const to of drag.targets){
  const r=topEl(to).getBoundingClientRect();
  const diffX=Math.abs(x-r.left-cw/2),diffY=Math.abs(y-r.top-ch/2);
  const inside=ev.clientX>=r.left&&ev.clientX<=r.right&&ev.clientY>=r.top&&ev.clientY<=r.bottom;
  const score=Math.hypot(diffX,diffY*.48)-(inside?cw*.24:0);
  if(score<best&&(inside||(diffX<cw*.8&&diffY<ch*.91))){best=score;dest=to}
 }
 return dest;
}
table.addEventListener('pointerdown',ev=>{
 const e=ev.target.closest('button,label');
 if(!e||!ev.isPrimary||ev.button!==0||automatic||panel.open||won(state))return;
 const suggested=activeHint;
 const native=e.tagName==='LABEL';
 if(native){e.suppressTap=false;e.suggestion=suggested}
 else ev.preventDefault();
 cancelDrag();clear();
 const from=e.dataset.pile,index=Number(e.dataset.i),els=from==='s'?[]:pile(from).slice(index).map(c=>cardMap.get(c));
 for(const el of els){el.dataset.z=el.style.zIndex;el.getAnimations().forEach(x=>x.cancel())}
 const targets=from==='s'?[]:[...columns,'f0','f1','f2','f3'].filter(to=>legal(state,{from,to,index}));
 drag={from,index,x:ev.clientX,y:ev.clientY,els,rect:e.getBoundingClientRect(),pointerId:ev.pointerId,targets,suggested,label:native?e:null};
 // Keep simple taps targeted at the original label, not the table.
 (native?e:table).setPointerCapture(ev.pointerId);
});
table.addEventListener('pointermove',ev=>{
 if(!drag||ev.pointerId!==drag.pointerId||drag.from==='s')return;
 const x=ev.clientX-drag.x,y=ev.clientY-drag.y;
 if(!drag.active&&Math.hypot(x,y)<6)return;
 drag.active=true;
 if(drag.label)drag.label.suppressTap=true;
 drag.els.forEach((el,i)=>{el.classList.add('held');el.style.zIndex=120+i;el.style.transform='translate3d('+x+'px,'+y+'px,0)'});
 const target=targetAt(ev);
 if(target!==drag.target){
  clear();drag.target=target;
  if(target)topEl(target).classList.add('target');
 }
});
table.addEventListener('pointerup',ev=>{
 if(!drag||ev.pointerId!==drag.pointerId)return;
 const {from,index,active,suggested,label}=drag, to=active?targetAt(ev):null;
 cancelDrag();
 if(label&&!active){
  // A long press can finish without a click. Never drop the card action.
  // A normal change redraws the table and detaches the old label first.
  setTimeout(()=>{
   if(label.isConnected&&!label.suppressTap&&!drag)tap(from,index,suggested);
  },180);
  return;
 }
 if(!active)tap(from,index,suggested);
 else if(to)step({from,index,to},false);
});
for(const k of ['pointercancel','lostpointercapture'])table.addEventListener(k,cancelDrag);
table.addEventListener('click',ev=>{
 if(ev.target.tagName==='INPUT'||ev.target.tagName==='LABEL')return;
 const b=ev.target.closest('button');
 if(b&&ev.detail===0)tap(b.dataset.pile,+b.dataset.i);
});
table.addEventListener('contextmenu',ev=>ev.preventDefault());
$('undo').onclick=undo;$('hint').onclick=hint;
function soundSetting(){
 const checkbox=$('soundcheck');
 if(!checkbox)return;
 checkbox.checked=soundAllowed()&&prefs.sound;
 checkbox.disabled=!soundAllowed();
 $('soundLabel').textContent=soundAllowed()?'Sound effects':'Muted in Canopy settings';
}
globalThis.canopySound?.onChange(()=>{updateButtons();soundSetting();});
$('sound').onclick=()=>{
 if(!soundAllowed())return status('Turn on game sounds in Canopy settings.');
 prefs.sound=!prefs.sound;updateButtons();save();if(prefs.sound)chime('hint');
};
document.addEventListener('keydown',e=>{
 if(panel.open||automatic||e.altKey||e.metaKey||e.ctrlKey||e.repeat)return;
 const k=e.key.toLowerCase();
 if(k==='h')hint();
 if(k==='u'||k==='z')undo();
 if(k==='d')tap('s');
 if(k==='escape'){cancelDrag();clear()}
});


// Menus are local to the game. A new deal always requires a second action.
function link(id,label,img){return '<button class="row link" id="'+id+'">'+label+icon(img)+'</button>'}
function toggle(k,label){return '<label class="row">'+label+'<input type="checkbox" id="'+k+'" '+(prefs[k]?'checked':'')+'></label>'}
function row(k,v){return '<div class="row"><span>'+k+'</span><span>'+v+'</span></div>'}
function setupHaptics(){
 const toggle=$('haptics'),test=$('testPulse'),note=$('pulseNote');
 const supported=nativeSwitch||vibrates;
 toggle.disabled=!supported;
 if(!supported)toggle.checked=false;
 if(nativeSwitch)toggle.setAttribute('switch','');
 function showResult(){
  if(!prefs.haptics)return;
  pulse();
  note.hidden=false;
  note.textContent=nativeSwitch
   ?'Expect a light tick on taps. If you feel nothing, check System Haptics in iPhone Settings → Sounds & Haptics and Vibration in Accessibility → Touch.'
   :'If you felt nothing, check your device’s vibration settings.';
 }
 if(nativeSwitch)bindSwitch(test,showResult);
 else test.onclick=showResult;
 test.hidden=!supported||!prefs.haptics;
 note.hidden=!!supported;
 if(!supported)note.textContent='This browser has no supported haptic control.';
}
function openSheet(type){
 cancelDrag();clear();tick();
 $('close').hidden=type==='win';
 if(type==='settings'){
  const testTag=nativeSwitch?'label':'button';
  sheet.innerHTML='<h2 id="modalName">Settings</h2>'+toggle('left','Deck on the right')+toggle('plain','Plain background')+toggle('soundcheck','<span id="soundLabel">Sound effects</span>')+toggle('haptics','Card haptics')+
   '<'+testTag+' id="testPulse">Test haptics</'+testTag+'><p class="muted" id="pulseNote" role="status" hidden></p>'+
   link('help','How to play','help')+link('stats','Statistics','stats')+
   '<button class="row link" id="install"><span>Install &amp; play offline</span>'+icon('info')+'</button>'+
   '<div class="row"><span>Canopy v'+build+'</span><button id="update">Check for updates</button></div>'+
   '<p class="muted" id="updateNote" role="status" hidden></p><p class="muted" id="ready"></p>';
  $('ready').textContent=offline;
  $('update').onclick=refreshGame;
  setupHaptics();
  soundSetting();
  for(const id of ['left','plain','soundcheck','haptics'])$(id).onchange=e=>{
   prefs[id==='soundcheck'?'sound':id]=e.target.checked;
   if(id==='haptics'){
    $('testPulse').hidden=!prefs.haptics;
    $('pulseNote').hidden=true;
   }
   paint();save();if(id==='soundcheck')chime('hint');
  };
  for(const id of ['help','stats','install'])$(id).onclick=()=>openSheet(id);
 }else if(type==='new'){
  let draw=state.draw;
  sheet.innerHTML='<h2 id="modalName">New game</h2><p>Choose how many cards to turn over at a time.</p><div class="choices"><button id="one">Draw 1</button><button id="three">Draw 3</button></div>'+
   '<button class="pill primary" id="shuffle">Deal new cards</button><button class="pill" id="again">Restart this deal</button>'+
   (state.moves&&!won(state)?'<p class="muted">Either choice will replace your current game.</p>':'');
  function choose(n){draw=n;$('one').setAttribute('aria-pressed',n===1);$('three').setAttribute('aria-pressed',n===3)}
  choose(draw);$('one').onclick=()=>choose(1);$('three').onclick=()=>choose(3);
  $('shuffle').onclick=()=>start(undefined,draw);$('again').onclick=()=>start(state.seed,state.draw);
 }else if(type==='win'){
  sheet.innerHTML='<div class="win"><img src="./pines.svg" alt=""><h2 id="modalName">You won!</h2><p>'+state.moves+' moves in '+fmt(elapsed)+'</p><p class="muted">'+(record.wins===1?'Your first win':record.wins+' games won')+'</p></div>'+
    '<button class="pill primary" id="next">Play again</button><button class="pill" id="change">Choose a game</button>';
  $('next').onclick=()=>start(undefined,state.draw);$('change').onclick=()=>openSheet('new');
 }else{
  if(type==='stats'){
   sheet.innerHTML='<h2 id="modalName">Statistics</h2>'+row('Games started',record.played)+row('Games won',record.wins)+row('Fastest win',record.best?fmt(record.best):'—')+row('Fewest moves',record.fewest||'—')+row('Current deal','Draw '+state.draw)+
    '<p class="muted">Saved on this device. A game starts on the first move.</p>';
  }else if(type==='install'){
   sheet.innerHTML='<h2 id="modalName">Play offline</h2><p><strong id="ready"></strong></p><ol><li>Tap Canopy above the table to open the game library.</li><li>In Safari, tap Share, then Add to Home Screen. Leave Open as Web App on if shown.</li><li>Open Canopy from that icon while online and tap the download button beside Solitaire.</li></ol><p class="muted">Games in the Offline tab are ready to play without a connection. Safari and the Home Screen app can have separate saves.</p><button id="verify" class="pill">Check again</button>';
   $('ready').textContent=offline;
   $('verify').onclick=()=>checkOffline(reportOffline,'solitaire');
  }else{
   sheet.innerHTML='<h2 id="modalName">How to play</h2><p>Move all 52 cards to the four suit piles, starting with aces and building up to kings.</p><ul><li>Build columns down in alternating colours, such as a red nine on a black ten. A king can start an empty column.</li><li>Tap a card to move it automatically, or drag it to choose the destination. Drag a card higher in a column to carry its run.</li><li>Tap the deck to draw '+state.draw+'. When it runs out, tap the empty deck to turn it over.</li><li>Tap Hint again for another option. If all the hidden cards are exposed and a win is found, tap Finish game.</li></ul><p class="muted">Deal again or switch draw modes in New game. Random deals may be unwinnable.</p>';
  }
  sheet.insertAdjacentHTML('beforeend','<button class="pill primary" id="back">Back to settings</button>');
  $('back').onclick=()=>openSheet('settings');
 }
 if(!panel.open)panel.showModal();
 panel.scrollTop=0;tick();
}
function start(seed,draw){
 panel.close();clear();
 state=deal(seed,draw);started=false;elapsed=0;history=[];hintCount=0;lastTick=0;
 tick();paint(false,true);chime('deal');save();
}
panel.addEventListener('close',tick);
$('settings').onclick=()=>openSheet('settings');
$('new').onclick=()=>openSheet('new');
$('close').onclick=()=>panel.close();
panel.addEventListener('click',e=>{
 if(e.target!==panel)return;
 const r=panel.getBoundingClientRect();
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)panel.close();
});
function reportOffline(message,ready){
 offline=message;canPlayOffline=ready;
 if($('ready'))$('ready').textContent=message;
}
async function refreshGame(){
 const button=$('update'),note=$('updateNote');
 button.disabled=true;button.textContent='Checking…';note.hidden=true;
 try{
  const latest=await checkForUpdate();
  if(latest>build){
   button.textContent='Reload to update';
   note.textContent='Version '+latest+' is ready. Your deal will be saved.';
   button.onclick=()=>{
    tick();save();
    if(nocache){note.textContent='Could not save your deal. Finish it before reloading.';return}
    location.reload();
   };
  }else{
   button.textContent='Check for updates';
   note.textContent='You’re up to date.';
  }
 }catch{
  button.textContent='Try again';
  note.textContent='Couldn’t check for updates. Check your connection and try again.';
 }finally{
  note.hidden=false;button.disabled=false;
 }
}
resize();paint(false,!saved);tick();
if(won(state))openSheet('win');
checkOffline(reportOffline,'solitaire');
window.addEventListener('online',()=>{if(!canPlayOffline)checkOffline(reportOffline,'solitaire')});

