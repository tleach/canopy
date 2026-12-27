import {hint} from './orchard-engine.js';
import {fruitArt} from './orchard-fruit.js';
import {art,orchardSymbols,terrainArt} from './orchard-art.js';
import {fresh,restore,stageFor,remaining,complete,rating,move,context,shuffle,design,today,district,goalName,goalText,skillNames,rules} from './orchard-trail.js';

const $=id=>document.getElementById(id);
const board=$('board'),modal=$('modal'),cells=[],overlays=[];
const fruitNames=['apple','orange','lemon','pear','blueberries','grapes'];
const powers=['','row','column','burst','wild','bee'];
const storage='canopy.orchard.v1',modes=['harvest','relaxed'];
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const row=i=>Math.floor(i/7),col=i=>i%7;
const adjacent=(a,b)=>a>=0&&b>=0&&a<49&&b<49&&Math.abs(row(a)-row(b))+Math.abs(col(a)-col(b))===1;
const count=n=>Number.isSafeInteger(n)&&n>=0;
const icon=id=>'<svg aria-hidden="true" viewBox="0 0 100 100"><use href="#fruit'+id+'"/></svg>';
const format=n=>n.toLocaleString('en-GB');
const stars=n=>'<span class="rating" aria-label="'+n+' of 3 stars">'+[1,2,3].map(i=>'<span class="'+(i<=n?'gold':'dim')+'">'+art('star')+'</span>').join('')+'</span>';
$('symbols').innerHTML=fruitArt.map((svg,i)=>svg.replaceAll('orchUid','f'+i).replace('<svg ','<symbol id="fruit'+i+'" ').replace('</svg>','</symbol>')).join('')+orchardSymbols;
$('map').innerHTML=art('map');
$('daily').innerHTML=art('daily');
let raw;
try{raw=JSON.parse(localStorage.getItem(storage));}catch{}
const data={mode:modes.includes(raw?.mode)?raw.mode:'harvest',daily:!!raw?.daily,sound:raw?.sound!==false,
 games:{},best:{},unlocked:{},records:{},parked:{}};
for(const id of [...modes,'daily']){
 const saved=restore(raw?.games?.[id]);
 if(saved&&(id==='daily'?saved.day===today():!saved.day))data.games[id]=saved;
 data.best[id]=count(raw?.best?.[id])?raw.best[id]:0;
 const highest=raw?.unlocked?.[id];
 data.unlocked[id]=Math.max(1,saved?.level||1,count(highest)&&highest<Number.MAX_SAFE_INTEGER-1?highest:1);
 const parked=restore(raw?.parked?.[id]);
 if(parked&&!parked.day&&parked.level===data.unlocked[id])data.parked[id]=parked;
 data.records[id]={};
 for(const [key,r] of Object.entries(raw?.records?.[id]||{})){
  if(count(+key)&&count(r?.stars)&&r.stars<=3&&count(r.score))data.records[id][key]={stars:r.stars,score:r.score};
 }
}
if(!data.games.daily)data.daily=false;
let game,stage,selected=-1,gesture=null,busy=false,stored=true,clue=[],noteTimer,audio;
const modeId=()=>data.daily?'daily':data.mode;
const relaxed=()=>modeId()==='relaxed';
const won=()=>complete(game,stage);
const ended=()=>won()||(!relaxed()&&game.left===0);
const currentBest=()=>data.records[modeId()][game.day||game.level];
const audioOn=()=>data.sound&&globalThis.canopySound?.enabled()!==false;
function save(){
 try{localStorage.setItem(storage,JSON.stringify(data));stored=true;}
 catch{stored=false;}
}
function marketTasks(d,g){
 return [
  {met:!!g&&complete(g,d),text:goalText(d)},
  {met:!!g&&g.score>=d.target,text:'Score '+format(d.target)+' points',short:'Score '+format(d.target)},
  {met:!!g?.skill,text:skillNames[d.skill],short:'Fire 2 powers at once'}
 ];
}
function marketHint(){
 const gap=stage.target-game.score;
 if(!game.turns&&!game.shuffled)return 'Swap the two glowing fruits to fire both powers.';
 if(gap>0)return format(gap)+' more '+(gap===1?'point':'points')+' for the score star.';
 if(!game.skill)return 'Match two special fruits in the same wave to earn a star.';
 return 'Both bonus stars earned! Finish your moves to advance.';
}
function marketStats(){
 const tasks=marketTasks(stage,game);
 $('marketGoals').innerHTML=tasks.map(({met,text,short})=>
  '<span class="marketTask'+(met?' met':'')+'">'+art('star')+
  '<span>'+(short||text)+'</span>'+(met?'<b>✓</b>':'')+'</span>').join('')+
  '<span class="marketInfo" aria-hidden="true">i</span>';
 $('objectives').setAttribute('aria-label','Market Day, level '+game.level+'. Score '+format(game.score)+
  '. '+game.left+' moves left. '+tasks.map(t=>t.text+(t.met?', earned.':'.')).join(' ')+' Show star goals.');
}
function message(text,until=0){
 clearTimeout(noteTimer);
 const prompts=[stage.notes,...stage.mechanics.map(k=>rules[k])];
 const fallback=selected>=0?'Tap a neighbouring fruit to swap.':
  stage.market?marketHint():
  game.turns&&game.turns%3===0&&!game.skill?'★ '+skillNames[stage.skill]:prompts[game.turns%prompts.length];
 $('note').textContent=!stored?'Storage unavailable. Progress may be lost.':text||fallback;
 if(until)noteTimer=setTimeout(()=>message(),until);
}
function startAudio(){
 if(!audioOn())return;
 try{
  if(globalThis.canopySound)audio=globalThis.canopySound.context();
  else if(!audio)audio=new (window.AudioContext||window.webkitAudioContext)();
  if(audio?.state==='suspended')audio.resume().catch(()=>{});
 }catch{}
}
function chime(notes,length=.15){
 if(!audio||!audioOn()||document.hidden)return;
 try{
  notes.forEach((hz,i)=>{
   const start=audio.currentTime+i*.065;
   for(const [ratio,volume] of [[1,.062],[2.01,.011]]){
    const wave=audio.createOscillator(),gain=audio.createGain();
    wave.type='sine';wave.frequency.value=hz*ratio;
    gain.gain.setValueAtTime(.0001,start);
    gain.gain.exponentialRampToValueAtTime(volume,start+.009);
    gain.gain.exponentialRampToValueAtTime(.0001,start+length/ratio);
    wave.connect(gain);gain.connect(audio.destination);
    wave.start(start);wave.stop(start+length+.02);
   }
  });
 }catch{}
}
function stats(){
 $('stageLabel').textContent=data.daily?'Daily':stage.market?'Market Day':'Level';
 $('level').textContent=data.daily?String(game.day).slice(-2):game.level;
 $('score').textContent=format(game.score);
 $('movesLabel').textContent=relaxed()&&!stage.market?'Moves':'Moves left';
 $('moves').textContent=relaxed()&&!stage.market?game.turns:game.left;
 $('moves').classList.toggle('urgent',!relaxed()&&game.left<=4&&!stage.market);
 $('order').hidden=stage.market;
 $('marketGoals').hidden=!stage.market;
 $('skill').hidden=stage.market;
 if(stage.market)marketStats();
 else regularStats();
 for(const id of [...modes,'daily'])$(id).setAttribute('aria-pressed',String(modeId()===id));
 $('sound').setAttribute('aria-pressed',String(audioOn()));
 $('sound').setAttribute('aria-label',audioOn()?'Mute Orchard Rush':'Enable Orchard Rush sounds');
 $('sound').title=audioOn()?'Mute sounds':'Enable sounds';
 $('progress').style.width=Math.min(100,game.score/stage.target*100)+'%';
 $('progress').classList.toggle('earned',game.score>=stage.target);
}
function regularStats(){
 $('objective').textContent=stage.goals.some(g=>g.kind)?'Goals':'Collect';
 $('goals').innerHTML=stage.goals.map(o=>{
  const n=remaining(game,o);
  return '<span class="goal'+(n?'':' done')+'" aria-label="'+goalName(o)+', '+n+' left">'+(o.kind?art(o.kind):icon(o.fruit))+(n||'✓')+'</span>';
 }).join('');
 const sunlight=$('sunlight');
 sunlight.innerHTML=[0,1,2].map(n=>'<svg viewBox="0 0 24 24" class="'+(n<game.sun?'lit':'')+'" aria-hidden="true"><use href="#sun"/></svg>').join('');
 sunlight.setAttribute('aria-label',game.sun+' of 3 sunlight · '+(relaxed()?'100 bonus points':'2 extra moves'));
 $('objectives').setAttribute('aria-label','Level goals and stars. '+goalText(stage)+'. '+skillNames[stage.skill]+'.');
 $('skill').textContent=game.skill?'★':'☆';
}
function lock(on){
 busy=on;
 for(const id of [...modes,'map','daily','objectives','hint','restart','help'])$(id).disabled=on;
 $('shuffle').disabled=on||game.shuffled;
 $('shuffle').title=game.shuffled?'Shuffle used this round':'One free shuffle per round';
 board.setAttribute('aria-busy',String(on));
}
function mark(index=-1,pair=[]){
 selected=index;clue=pair;
 cells.forEach((cell,i)=>{
  cell.classList.toggle('selected',i===selected);
  cell.classList.toggle('hint',clue.includes(i));
  cell.setAttribute('aria-pressed',String(i===selected));
 });
}
function paint(tiles,terrain=game.terrain){
 cells.forEach((cell,i)=>{
  const value=tiles[i],mark=terrain[i],kind=mark?.kind,feature=stage.belt[i],portal=stage.portal[i];
  const name=[kind,mark?.left,feature,portal].join('/');
  if(cell.valueId===value&&cell.ground===name)return;
  const hole=value===-1,basket=value===36,power=basket||hole?0:Math.floor(value/6);
  const piece=cell.firstElementChild;
  if(cell.valueId!==value){
   cell.classList.toggle('hole',hole);
   piece.className=power?'piece special p'+power:'piece';
   piece.innerHTML=hole?'':basket?art('basket'):icon(value%6)+(power===5?art('bee'):'');
  }
  if(cell.ground!==name||cell.valueId===-1||hole){
   const info={hole,conveyor:feature,portal};
   if(kind)info[kind]=mark.left;
   overlays[i].innerHTML=terrainArt(info);
  }
  cell.valueId=value;cell.ground=name;
  cell.setAttribute('aria-disabled',String(hole||kind==='vine'));
  cell.setAttribute('aria-label','Row '+(row(i)+1)+', column '+(col(i)+1)+', '+
    (hole?'gap':basket?'basket':fruitNames[value%6])+(power?', '+powers[power]+' power':'')+
    (kind?', '+kind+(mark.left>1?', two hits':''):'')+(feature?', moving '+(feature<0?'left':'right'):'')+(portal?', portal '+portal:''));
 });
}
function load(mode,level,attempt=0){
 data.daily=mode==='daily';
 if(!data.daily)data.mode=mode;
 if(data.daily&&data.games.daily?.day!==today())level=1;
 const held=data.parked[mode],active=data.games[mode];
 if(level||!active){
  if(active&&!data.daily&&active.level===data.unlocked[mode]&&level<active.level&&active.turns)
   data.parked[mode]=active;
  if(level===held?.level&&held){
   data.games[mode]=held;delete data.parked[mode];
  }else data.games[mode]=fresh(level||1,data.daily?today():0,attempt);
 }
 game=data.games[mode];stage=stageFor(game);
 if(won())record();
 const first=game.board.findIndex((v,i)=>v!==-1&&game.terrain[i]?.kind!=='vine');
 cells.forEach((cell,i)=>cell.tabIndex=first===i?0:-1);
 gesture=null;mark();save();stats();paint(game.board);lock(false);message();
 if(ended())finish();
}
// Animate only the fruit inside each stationary grid square. Input, focus
// and layout stay fixed for the entire swap and its automatic cascades.
async function motion(el,frames,duration,easing='ease-out'){
 if(reduce.matches||document.hidden||!el.animate)return;
 let animation;
 try{
  animation=el.animate(frames,{duration,easing});
  await animation.finished;
 }catch{}finally{
  // Release the transform before the next gesture, even if interrupted.
  animation?.cancel?.();
 }
}
function swapMotion(a,b,invalid){
 return Promise.all([[a,b],[b,a]].map(([i,j])=>{
  const dx=(col(j)-col(i))*116.28,dy=(row(j)-row(i))*116.28;
  const moved={transform:'translate('+dx+'%,'+dy+'%) scale(1.05)'};
  const rest={transform:'translate(0,0)'};
  const frames=invalid?[rest,{...moved,offset:.4},{...moved,offset:.55},rest]:[rest,moved];
  return motion(cells[i].firstElementChild,frames,invalid?310:128,'ease-in-out');
 }));
}
function burst(wave,n){
 if(reduce.matches||document.hidden||!$('flare').animate)return;
 const middle=wave.cleared[Math.floor(wave.cleared.length/2)];
 const popup=document.createElement('b');
 popup.textContent=(n?'×'+Math.min(n+1,5)+'  ':'')+'+'+wave.score;
 if(wave.combo||wave.bonus>=80)popup.className='specialScore';
 popup.style.left=(15+col(middle)*11.5)+'%';
 popup.style.top=(10+row(middle)*13)+'%';
 $('flare').append(popup);
 motion(popup,[{opacity:0,transform:'translate(-50%,0) scale(.5)'},{offset:.2,opacity:1,transform:'translate(-50%,-40%) scale(1.12)'},{opacity:0,transform:'translate(-50%,-150%)'}],550).then(()=>popup.remove());
 for(const i of wave.cleared.slice(0,14)){
  for(let k=0;k<3;k++){
   const spark=document.createElement('i');
   spark.style.left=(8+col(i)*13.6)+'%';spark.style.top=(8+row(i)*13.6)+'%';
   $('flare').append(spark);
   const phi=(i+n+k*2.094),dist=19+(i%5)*4;
   motion(spark,[{transform:'scale(1.15)'},{opacity:0,transform:'translate('+Math.sin(phi)*dist+'px,'+Math.cos(phi)*dist+'px) scale(.15)'}],335).then(()=>spark.remove());
  }
 }
}
const matchNames={three:'',four:'Four in a row',bend:'Burst',five:'Five in a row',bee:'Honeybee'};
const activatedNames=['','Row clear','Column clear','Burst','Wild harvest','Bee flight'];
function label(wave){
 return wave.combo||(wave.double?'Double harvest':matchNames[wave.shapes[0]])||
  activatedNames[Math.floor(wave.before[wave.activated[0]]/6)]||'';
}
function flyBees(w){
 if(!w.targets.length||reduce.matches||document.hidden||!$('flare').animate)return;
 const from=w.activated.find(i=>w.before[i]>=30);
 if(from===undefined)return;
 for(const target of w.targets.slice(0,6)){
  const bee=document.createElement('span');
  bee.innerHTML=art('bee');bee.className='flight';$('flare').append(bee);
  const point=i=>({left:(2+col(i)*13.75)+'%',top:(2+row(i)*13.75)+'%'});
  motion(bee,[point(from),{left:(3+(col(from)+col(target))*6.8)+'%',top:Math.max(1,(row(from)+row(target))*6-8)+'%',transform:'scale(1.32) rotate(-15deg)'},point(target)],235).then(()=>bee.remove());
 }
}
// Draw a beam between the ends of the affected row or column. All effects
// live in the overlay so the pieces and their touch areas stay in place.
function powerTrails(wave){
 if(!wave.activated.length||reduce.matches||document.hidden||!$('flare').animate)return;
 function flash(i,type){
  const spot=document.createElement('span'),beam=type===1||type===2;
  const x=8.85+col(i)*13.7,y=8.85+row(i)*13.7;
  spot.className='powerTrail '+(beam?'beam':'ring');
  spot.style.left=(type===1?50:x)+'%';spot.style.top=(type===2?50:y)+'%';
  const size=beam?98:type===4?90:type===6?68:41;
  spot.style.width=(type===2?2:size)+'%';spot.style.height=(type===1?2:size)+'%';
  if(beam)spot.style.transformOrigin=type===1?x+'% center':'center '+y+'%';
  $('flare').append(spot);
  const axis=type===1?'scaleX':type===2?'scaleY':'scale',at='translate(-50%,-50%) '+axis;
  motion(spot,[{transform:at+'(.09)',opacity:.5},{offset:.52,transform:at+'(1)',opacity:.93},
   {transform:at+'(1.04)',opacity:0}],beam?236:270).then(()=>spot.remove());
 }
 const pivot=wave.runs[0].includes(wave.from)?wave.from:wave.to;
 if(wave.combo==='Cross clear'||wave.combo==='Wide cross'){
  const r=wave.combo==='Wide cross'?1:0;
  for(let k=-r;k<=r;k++){
   if(row(pivot)+k>=0&&row(pivot)+k<7)flash(pivot+7*k,1);
   if(col(pivot)+k>=0&&col(pivot)+k<7)flash(pivot+k,2);
  }
 }else if(wave.combo==='Big burst')flash(pivot,6);
 else if(wave.combo==='Flying line'||wave.combo==='Flying burst'){
  const carry=wave.activated.map(i=>Math.floor(wave.before[i]/6)).find(t=>t!==5);
  if(wave.targets.length)flash(wave.targets[0],carry);
 }else for(const i of wave.activated.slice(0,8)){
  const type=Math.floor(wave.before[i]/6);
  if(type!==5)flash(i,type);
 }
}
async function waveMotion(wave,n,terrain){
 paint(wave.before,terrain);
 const duration=wave.targets.length?248:wave.combo?215:wave.activated.length?178:n>2?88:132;
 powerTrails(wave);flyBees(wave);burst(wave,n);
 const tones=[392,494,587,784,988,1175],k=Math.min(n,4);
 chime(wave.combo?[523,659,784,1047]:wave.bonus?[tones[k],tones[k+1],1175]:[tones[k]],wave.combo ? .26 : .15);
 await Promise.all(wave.cleared.map(i=>motion(cells[i].firstElementChild,[
  {transform:'scale(1)'},{transform:'scale(1.17)',offset:.32},{transform:'scale(.25)',opacity:0}
 ],duration)));
 paint(wave.after,wave.terrain);
 await Promise.all(cells.map((cell,i)=>{
  const source=wave.sources[i],drop=row(source)-row(i),made=wave.created.includes(source);
  const dx=source<0?0:col(source)-col(i);
  if((!drop&&!made&&!dx)||wave.after[i]===-1)return;
  const jump=dx&&Math.abs(dx)>1;
  const start=jump?'translateY(-45%)':'translate('+dx*116.28+'%,'+drop*116.28+'%)';
  return motion(cell.firstElementChild,[
   {transform:start+' scale('+(made ? .65 : 1)+')',opacity:source<0||jump?0:1},
   {offset:.8,transform:'translateY(5%) scale('+(made?1.13:1)+')',opacity:1},
   {transform:'none'}
  ],(n>2?105:158)+Math.min(120,Math.abs(drop)*21),'cubic-bezier(.35,.07,.63,1)');
 }));
}
function record(){
 const mode=modeId();
 data.best[mode]=Math.max(data.best[mode],game.score);
 if(!won())return;
 const key=game.day||game.level,old=currentBest();
 data.records[mode][key]={score:Math.max(old?.score||0,game.score),stars:Math.max(old?.stars||0,rating(game,stage))};
 if(!data.daily)data.unlocked[mode]=Math.max(data.unlocked[mode],game.level+1);
}
function blockedCell(i){
 if(game.board[i]!==-1&&game.terrain[i]?.kind!=='vine')return false;
 mark();message(game.board[i]===-1?'Fruit falls past gaps.':rules.vine,2500);return true;
}
async function swap(a,b){
 if(busy||ended()||!adjacent(a,b)||blockedCell(a)||blockedCell(b))return;
 mark();lock(true);message(' ');
 const outcome=move(game,stage,a,b,relaxed());
 if(!outcome){
  chime([185,150],.11);
  try{await swapMotion(a,b,true);}
  finally{lock(false);message('No match. No move used.',2400);}
  return;
 }
 const {waves,score}=outcome;
 record();save();
 try{
  await swapMotion(a,b,false);
  for(const [i,wave] of waves.entries()){
   const name=label(wave);
   if(name||i)message((name||'Cascade ×'+Math.min(i+1,5))+' · +'+wave.score);
   await waveMotion(wave,i,i?waves[i-1].terrain:outcome.terrain);
  }
 }finally{
  paint(game.board);stats();lock(false);
  if(ended())finish();
  else{
   const combo=waves.find(w=>w.combo)?.combo;
   const event=combo||label(waves[0])||(waves.some(w=>w.delivered.length)?'Basket delivered':waves.some(w=>w.grown.length)?'In bloom':'');
   const cascade=waves.length>1?'Cascade ×'+Math.min(5,waves.length):'';
   const reward=outcome.sun?(relaxed()?'+100 sun bonus':'+2 moves'):outcome.spread!=null?'Honey spread':
    outcome.newSkill?(stage.market?'★ Power star earned':'★ Skill earned'):outcome.reshuffled?'Fresh fruit':waves.length>1&&!stage.market?'+1 sun':'';
   if(outcome.sun)chime([523,659,784,1047],.3);
   message([event,cascade,'+'+format(score),reward].filter(Boolean).join(' · '),event||reward?2600:1400);
  }
 }
}
function tap(i){
 if(busy||modal.open)return;
 if(ended()){finish();return;}
 if(blockedCell(i))return;
 if(selected===i){mark();message();return;}
 if(adjacent(selected,i)&&selected>=0){swap(selected,i);return;}
 mark(i);chime([355],.065);message();
}
function cellAt(e){
 const r=board.getBoundingClientRect();
 const x=Math.floor(7*(e.clientX-r.left)/r.width),y=Math.floor(7*(e.clientY-r.top)/r.height);
 return x>=0&&x<7&&y>=0&&y<7?x+y*7:-1;
}
board.addEventListener('pointerdown',e=>{
 if(busy||gesture||e.button!==0||modal.open)return;
 const cell=cellAt(e);
 if(cell<0)return;
 e.preventDefault();startAudio();
 board.setPointerCapture(e.pointerId);
 gesture={pointer:e.pointerId,x:e.clientX,y:e.clientY,cell};
});
function swipe(e){
 if(!gesture||gesture.pointer!==e.pointerId)return;
 const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
 if(Math.max(Math.abs(dx),Math.abs(dy))<board.getBoundingClientRect().width*.045)return;
 const a=gesture.cell;
 const b=a+(Math.abs(dx)>Math.abs(dy)?Math.sign(dx):Math.sign(dy)*7);
 gesture=null;
 if(adjacent(a,b))swap(a,b);
 else{mark();message('Swipe towards a neighbouring fruit.',2000);}
}
board.addEventListener('pointermove',swipe);
board.addEventListener('pointerup',e=>{
 if(gesture?.pointer!==e.pointerId)return;
 swipe(e);
 if(gesture){const i=gesture.cell;gesture=null;tap(i);}
});
for(const event of ['pointercancel','lostpointercapture'])board.addEventListener(event,e=>{if(gesture?.pointer===e.pointerId)gesture=null;});
for(let i=0;i<49;i++){
 const cell=document.createElement('button');
 cell.className='cell';cell.tabIndex=i? -1:0;
 cell.append(document.createElement('span'));
 const terrain=document.createElement('span');terrain.className='terrain';overlays.push(terrain);cell.append(terrain);
 cell.onclick=e=>{if(e.detail===0){startAudio();tap(i);}};
 cells.push(cell);board.append(cell);
}
board.addEventListener('keydown',e=>{
 if(busy||gesture)return;
 const i=cells.indexOf(e.target);
 if(e.key==='Escape'){mark();message();return;}
 const step={ArrowUp:-7,ArrowDown:7,ArrowLeft:-1,ArrowRight:1}[e.key];
 if(!step||i<0)return;
 e.preventDefault();
 let j=i+step;
 while(adjacent(j-step,j)&&(game.board[j]===-1||game.terrain[j]?.kind==='vine'))j+=step;
 if(adjacent(j-step,j)){
  cells[i].tabIndex=-1;cells[j].tabIndex=0;cells[j].focus();
 }
});
function show(title,description,actions,win=false){
 $('sheet').className=win?'win':'';
 $('sheet').innerHTML=(win?'<svg id="badge" viewBox="0 0 24 24"><use href="#sun"/></svg>':'')+'<h2 id="heading">'+title+'</h2>'+description+
  actions.map(([text],i)=>'<button class="'+(i?'':'primary')+'" id="action'+i+'">'+text+'</button>').join('');
 actions.forEach(([,fn],i)=>$('action'+i).onclick=()=>{modal.close();fn?.();});
 if(!modal.open)modal.showModal();
 else $('action0')?.focus?.();
 modal.scrollTop=0;
}
const modeName=()=>data.daily?'Daily challenge':relaxed()?'Relaxed':'Harvest';
const dateLabel=day=>String(day).replace(/^(....)(..)(..)$/,'$3/$2/$1');
const nickname=()=>data.daily?dateLabel(game.day):district(game.level)+' · Level '+game.level;
function guide(d){
 return d.mechanics.length?'<div class="mechanics">'+d.mechanics.map(k=>art(k)+'<span>'+rules[k]+'</span>').join('')+'</div>':'';
}
function achievements(d,g){
 const line=(yes,txt)=>'<div class="task '+(yes?'met':'')+'">'+art('star')+'<span>'+txt+'</span></div>';
 if(d.market)return '<div class="tasks">'+marketTasks(d,g).map(t=>line(t.met,t.text)).join('')+'</div>';
 return '<div class="tasks">'+line(g&&complete(g,d),goalText(d))+
  line(g?.score>=d.target,'Score '+format(d.target)+' points')+line(g?.skill,skillNames[d.skill])+'</div>';
}
function detail(d=stage,g=game){
 if(d.market)return '<p>'+rules.market+'</p>'+achievements(d,g)+
  '<p>Swap two glowing fruits to make a match and fire both powers. You can also set off a chain where one power triggers another.</p>';
 return achievements(d,g)+guide(d);
}
function again(){
 const n=game.level;
 load(modeId(),n,game.day?0:game.attempt+1);
}
function finish(){
 const success=won(),best=currentBest(),recap=game.bestCombo?'<p class="recap">Best move +'+format(game.bestCombo)+
   (game.bestWave>1?'<br>Longest cascade · '+game.bestWave+' waves':'')+(game.finishBonus?'<br>Spare moves +'+format(game.finishBonus):'')+'</p>':'';
 if(success)chime([523,659,784,1047],.36);
 message(success?(stage.market?'Market Day complete!':'Harvest complete!'):'Out of moves');
 const goBack=()=>load(data.mode);
 const primary=data.daily?[success?'Return to '+(data.mode==='relaxed'?'Relaxed':'Harvest'):'Try again',success?goBack:again]:
  success?['Next level',()=>load(data.mode,game.level+1)]:['Try again',again];
 const secondary=success?['Replay level',again]:data.daily?['Return to orchard',goBack]:['Play relaxed',()=>load('relaxed')];
 show(success?stage.market?'Market Day complete!':'Harvest complete!':'Out of moves',
  '<p class="subtitle">'+modeName()+' · '+nickname()+'</p>'+
  (success?'<div class="award">'+stars(rating(game,stage))+'</div>':'')+
  '<div class="points">'+format(game.score)+' points</div>'+recap+
  '<p class="subtitle">'+game.turns+' moves · Best here '+(best?format(best.score):'—')+'</p>'+
  achievements(stage,game),[primary,secondary,[data.daily?'Back to Canopy':'Orchard map',data.daily?()=>location.assign('./'):()=>mapPage()],
  ...data.daily?[]:[['Back to Canopy',()=>location.assign('./')]]],success);
}
modal.oncancel=e=>{if(ended())e.preventDefault();};
function resume(){if(ended())finish();}
function mapPage(page=Math.floor(((data.daily?data.unlocked[data.mode]:game.level)-1)/10)){
 const mode=data.mode,max=data.unlocked[mode],records=data.records[mode],start=page*10+1;
 const limit=Math.max(9,Math.floor((max-1)/10));
 const focus=data.daily?max:game.level;
 const path=[[13,14],[39,10],[67,13],[86,34],[61,39],[33,37],[13,59],[35,66],[62,64],[85,82]];
 const trail='<svg class="road" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline points="'+path.map(p=>p.join(',')).join(' ')+'"/></svg>';
 const nodes=path.map(([x,y],i)=>{
  const n=start+i,done=records[n],open=n<=max;
  const title='Level '+n+(n%5?'':' · Market Day')+(open?(done?' · '+done.stars+' stars':''):' · Locked');
  return '<button id="stop'+i+'" class="stop'+(n===focus?' here':'')+(n%5?'':' fair')+'" aria-label="'+title+'" style="left:'+x+'%;top:'+y+'%"'+(open?'':' disabled')+'>'+
   (open?'':art('lock'))+'<span>'+n+'</span>'+(done?stars(done.stars):n%5?'':art('market'))+'</button>';
 }).join('');
 show(district(start),'<div class="pager"><button id="prev" aria-label="Previous orchard"'+(!page?' disabled':'')+'>‹</button>'+
  '<span>'+(mode==='relaxed'?'Relaxed':'Harvest')+' · '+start+'–'+(start+9)+'</span><button id="nextPage" aria-label="Next orchard"'+(page>=limit?' disabled':'')+'>›</button></div>'+
  '<div class="trail">'+trail+nodes+'</div><p class="subtitle">One star opens the next level.</p>',
  [['Continue · '+max,()=>{if(max!==game.level||data.daily)load(mode,max);else resume();}],['Close',resume]]);
 $('sheet').className='atlas';
 $('prev').onclick=()=>{if(page>0)mapPage(page-1);};
 $('nextPage').onclick=()=>{if(page<limit)mapPage(page+1);};
 path.forEach((_,i)=>{
  const n=start+i;
  if(n>max)return;
  $('stop'+i).onclick=()=>{
   const active=data.games[mode]?.level===n?data.games[mode]:data.parked[mode]?.level===n?data.parked[mode]:null;
   const d=active?stageFor(active):design(n);
   const previous=records[n];
   show((d.market?'Market Day':'Level '+n),
    '<p>'+district(n)+(previous?' · Best '+format(previous.score):'')+'</p>'+
    (previous?stars(previous.stars):'')+detail(d,active),
    [[active&&!complete(active,d)?'Resume':'Play level',()=>{
     if(active&&active===data.games[mode]&&!complete(active,d))load(mode);
     else load(mode,n);
    }],['Back to map',()=>mapPage(page)]]);
  };
 });
}
$('map').onclick=()=>{if(!gesture&&!busy)mapPage();};
$('objectives').onclick=()=>{
 if(gesture||busy)return;
 const best=currentBest();
 const recordText=best&&best.score?'Your best here is '+format(best.score)+' points.':'';
 show(stage.market?'Market Day · Level '+game.level:nickname(),detail(stage,game)+
  (stage.market?(recordText?'<p>'+recordText+'</p>':''):'<p>One star opens the next level. '+recordText+'</p>'),
  [['Continue',resume],['Orchard map',()=>mapPage()]]);
};
$('daily').onclick=()=>{
 if(gesture||busy)return;
 const date=today(),active=data.games.daily?.day===date?data.games.daily:null;
 const d=design(1,date),best=data.records.daily[date];
 show('Daily challenge','<p>'+dateLabel(date)+' · '+d.moves+' moves'+(best?' · Best '+format(best.score):'')+
  '</p>'+detail(d,active)+'<p>Everyone gets the same puzzle and refills. A new challenge arrives at midnight UTC. Your other games stay saved.</p>',
  [[active?'Resume daily':'Play daily',()=>load('daily')],[data.daily?'Return to orchard':'Close',data.daily?()=>load(data.mode):resume]]);
};
$('help').onclick=()=>{
 if(gesture||busy)return;
 show('How to play','<p>Swap neighbours to make a line of three or more, or a 2×2 square. Every swap needs a match, even with specials. A miss slides back for free.</p>'+
  (game.legacy?'<p>This saved round uses the original line matches. Squares and new goals start on your next board or after a restart.</p>':'')+
  '<div class="rules"><b>3</b><span>Three · 30 points</span>'+art('bee')+'<span>Square · 60. A bee seeks out a target.</span><b>↔</b><span>Four · 80. Clears a row or column.</span>'+
  '<b>✹</b><span>T or L · 120. Bursts around the corner.</span><b>★</b><span>Five · 150. A wild clears the other fruit type.</span></div>'+
  '<p>Match a special to fire it. Two separate matches in one swap earn 50 extra points. Each power fired earns 30, with 50 more for two or more in one wave. Falling fruit multiplies the harvest up to ×5.</p>'+
  '<p>Two lines clear a cross. A line and a burst widen it. Two bursts clear a 5×5 area. Bees carry powers to targets and wilds spread them across a fruit type. Two wilds clear all fruit.</p>'+
  '<p>Three moves with cascades earn two extra moves in Harvest or 100 points in Relaxed. Each spare Harvest move earns 40 points. On Market Day, finish ten moves to advance. Earn extra stars by reaching the score target and firing two powers in the same wave.</p>'+
  '<p>Tap the score for goals and stars. Use the map to replay earlier levels. The calendar opens a daily challenge. Relaxed gives you unlimited moves on regular boards. Each mode saves separately.</p>'+
  guide(stage),[['Got it',resume]]);
};
$('hint').onclick=()=>{
 if(gesture||busy||ended())return;
 mark(-1,hint(game.board,context(game,stage))||[]);
 message('Swap the two highlighted pieces.');
};
$('shuffle').onclick=async()=>{
 if(gesture||busy||game.shuffled||ended())return;
 if(!shuffle(game,stage)){message('No new arrangement found. Shuffle kept.',2000);return;}
 mark();lock(true);save();startAudio();chime([392,523,659],.13);
 const free=cells.filter((_,i)=>game.board[i]!==36&&game.board[i]>=0&&game.terrain[i]?.kind!=='vine');
 try{
  await Promise.all(free.map(cell=>motion(cell.firstElementChild,[{transform:'scale(1)'},{transform:'scale(.05) rotate(-35deg)'}],138)));
  paint(game.board);
  await Promise.all(free.map(cell=>motion(cell.firstElementChild,[{transform:'scale(.05) rotate(25deg)'},{transform:'none'}],175)));
 }finally{paint(game.board);lock(false);message('Shuffled · Your progress is safe.',2200);}
};
$('restart').onclick=()=>{
 if(gesture||busy)return;
 show(data.daily?'Restart daily?':'Restart level '+game.level+'?','<p>'+(data.daily?'Replay the same daily board.':'Start this level with a fresh layout.')+' This resets your progress on this board only.</p>',
  [['Restart level',again],['Keep playing',resume]]);
};
$('sound').onclick=()=>{
 if(globalThis.canopySound?.enabled()===false){message('Turn on Game sounds in Canopy settings.',3500);return;}
 data.sound=!data.sound;startAudio();chime([523,659,784]);stats();save();
 message(data.sound?'Sound on':'Sound off',1250);
};
for(const mode of modes)$(mode).onclick=()=>{if(!gesture&&!busy&&modeId()!==mode)load(mode);};
document.addEventListener('visibilitychange',()=>{if(document.hidden)gesture=null;});
load(modeId());
globalThis.canopySound?.onChange(stats);
