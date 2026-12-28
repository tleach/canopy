import {checkForUpdate} from './offline.js';

// Direct game launches can install a new version too. Never interrupt a round.
// Only the library decides when to switch the visible page.
function update(){
 if(!document.hidden && navigator.onLine!==false && 'serviceWorker' in navigator)
  checkForUpdate().catch(()=>{});
}
window.addEventListener('online',update);
document.addEventListener('visibilitychange',update);
window.addEventListener('pageshow',event=>{if(event.persisted)update();});
update();
const game=document.body.dataset.game;
if(game)try{localStorage.setItem('canopy.lastPlayed',game);}catch{}

// A gesture unlocks Web Audio before a delayed action (a cat mark, a
// falling tile or a cue strike). Cues come from the games' own decisions,
// never from a generic click handler. All sounds are synthesised locally.
const soundKey='canopy.sound';
function gameSounds(){
 try{return localStorage.getItem(soundKey)!=='off';}catch{return true;}
}
let active=gameSounds(),armed=false,audio,lastStep=-Infinity;
const listeners=new Set();
function silence(){
 armed=false;lastStep=-Infinity;
 try{audio?.close()?.catch(()=>{});}catch{}
 audio=null;
}
function refreshSound(){
 const enabled=gameSounds();
 if(enabled===active)return;
 active=enabled;
 if(!active)silence();
 for(const update of listeners)update();
}
window.addEventListener('storage',e=>{if(!e.key||e.key===soundKey)refreshSound();});
window.addEventListener('pageshow',refreshSound);
window.addEventListener('pagehide',silence);
function context(){
 if(!active||!armed||document.hidden)return null;
 try{
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio)return null;
  if(!audio||audio.state==='closed'){audio=new Audio();lastStep=-Infinity;}
  if(audio.state==='suspended'||audio.state==='interrupted')audio.resume().catch(()=>{});
  return audio;
 }catch{return null;}
}
function arm(){
 if(document.hidden||!active)return;
 armed=true;
 // Skip the warm-up while a game's own speaker is muted.
 if(document.getElementById?.('sound')?.getAttribute?.('aria-pressed')!=='false')context();
}
for(const event of ['pointerdown','pointerup','touchend','keydown','click']){
 document.addEventListener(event,arm,{capture:true,passive:true});
}

// Pentatonic steps stay consonant even when several short moves overlap.
// Each voice sets its pitch, decay, pitch sweep and a quiet upper partial.
const degrees=[0,2,4,7,9];
const voices={
 //             Hz     s   end/start  partial   volume
 motor:         [415, .145, 1.04,       2.02,     .038],
 moonmoth:      [609, .205, 1.02,       2.99,     .032],
 barnstack:     [392, .285, 1.01,       2.01,     .04],
 spider:       [415, .113, .93,        2.03,     .038],
 alibi:        [294, .108, .91,        2.37,     .046],
 crown:        [235, .14,  .87,        2.8,      .065],
 marbles:      [645, .145, .98,        2.45,     .05],
 gems:         [587, .17,  1.04,       2.1,      .04],
 fern:         [494, .13,  1.16,       2.5,      .042],
 prism:        [415, .25,  .997,       3,        .044],
 golf:         [438, .192, .93,       1.99,     .05],
 kickabout:    [330, .17,  .99,        2.03,     .046],
 rally:        [392, .18,  .996,       2.01,     .043],
 bloom:        [440, .084, .84,        2.4,      .047],
 cats:         [392, .155, 1.18,       2,        .049],
 flowers:      [329, .46,  1,          2,        .04],
 glow:         [523, .17,  1.025,      3,        .043],
 jade:         [760, .095, .96,        2.7,      .053],
 loose:        [247, .205, .985,       3,        .062],
 slip:         [392, .135, 1.62,       2,        .048],
 sudoku:       [494, .068, .75,        2.6,      .044],
 summit:       [262, .178, .99,        2,        .061],
 tide:         [350, .152, 1.5,        2,        .05],
 wind:         [494, .158, 1.018,      2,        .045]
};
function note(ctx,hz,at,length,volume,sweep,attack=Math.min(.012,length*.08)){
 const tone=ctx.createOscillator(),envelope=ctx.createGain();
 const end=at+length;
 tone.frequency.setValueAtTime(hz,at);
 tone.frequency.exponentialRampToValueAtTime(hz*sweep,at+length*.6);
 envelope.gain.setValueAtTime(.0001,at);
 envelope.gain.exponentialRampToValueAtTime(volume,at+attack);
 envelope.gain.exponentialRampToValueAtTime(.0001,end);
 tone.connect(envelope);envelope.connect(ctx.destination);
 tone.start(at);tone.stop(end+.005);
}
// A light plastic shell clicks against the wood. The far bat sounds lower
// and quieter, the table rings a little longer, and the net damps the click.
// Each impact uses a body resonance, a higher shell tone and a brief attack.
const impacts={
 //       body Hz  shell Hz  decay   gain
 bat:       [725,  1480,    .071,   .078],
 rival:     [584,  1350,    .076,   .060],
 bounce:    [364,  1190,    .091,   .045],
 net:       [248,   475,    .049,   .039]
};
function rallyImpact(ctx,kind,step){
 const [body,shell,decay,gain]=impacts[kind];
 const speed=Math.max(0,Math.min(6,step))/6;
 const at=ctx.currentTime,level=gain*(.64+.36*speed),pitch=.98+.06*speed;
 note(ctx,body*pitch,at,decay,level,.94,.001);
 note(ctx,shell*pitch,at,decay*.67,level*(kind==='bounce' ? .95 : .62),.985,.0007);
 note(ctx,shell*1.87,at,.017,level*(.22+.14*speed),.81,.0005);
}
// The low note is the ball compressing, the high one the boot or board.
// A goal gets a short double whistle, distinct from the match result.
const footballHits={
 //       body Hz  tap Hz   decay   gain   sweep
 kick:      [212,   620,    .136,   .105,   .48],
 tackle:    [165,   380,    .094,   .086,   .61],
 block:     [266,   770,    .101,   .072,   .70],
 take:      [324,   578,    .071,   .049,   .76],
 save:      [147,   892,    .183,   .098,   .60],
 wall:      [228,   480,    .086,   .061,   .69],
 post:      [714,  1567,    .207,   .052,   .98]
};
function footballImpact(ctx,kind,step){
 const [body,tap,length,gain,sweep]=footballHits[kind];
 const speed=Math.max(0,Math.min(6,step))/6,at=ctx.currentTime;
 const level=gain*(.67+.33*speed),pitch=.97+.06*speed;
 note(ctx,body*pitch,at,length,level,sweep,.002);
 note(ctx,tap*pitch,at,kind==='post'?.124:.036,level*.53,kind==='post'?.99:.67,.001);
 if(kind==='tackle')note(ctx,237,at+.049,.084,level*.64,.58,.002);
}
function play(event,step=0){
 const ctx=context();
 if(!ctx||!voices[game])return;
 try{
  if(game==='rally'&&Object.hasOwn(impacts,event))return rallyImpact(ctx,event,step);
  const now=ctx.currentTime;
  if(game==='motor'){
   if(event==='count'||event==='go'){
    const go=event==='go';
    note(ctx,go?880:440,now,go?.52:.19,.064,1,.002);
    note(ctx,go?1320:880,now,go?.31:.1,.022,1,.002);
    return;
   }
   if(event==='boost'||event==='pulse'||event==='bump'){
    const hit=event==='bump',hz=hit?190:event==='boost'?92:380;
    note(ctx,hz,now,hit?.12:.52,.064,hit?.4:3.2,.004);
    note(ctx,hz*2,now+.02,hit?.06:.36,.028,hit?.48:2.8,.004);
    return;
   }
  }
  if(game==='moonmoth'){
   if(event==='light')event='bonus';
   if(event==='catch')event='pair';
   if(event==='lose')event='error';
  }
  if(game==='barnstack'){
   // Soft impacts deepen with size. Each new pair adds a step to the chime.
   const tier=Math.min(10,Math.max(0,Math.floor(step)));
   if(event==='pop'){
    note(ctx,240,now,.12,.062,3.5,.002);
    note(ctx,680,now+.025,.105,.023,1.8,.002);
    return;
   }
   if(event==='drop'||event==='land'){
    const drop=event==='drop',hz=(drop?555:275)*2**(-tier/12);
    note(ctx,hz,now,drop ? .106 : .077,drop ? .029 : .045,drop ? .65 : .54,.003);
    note(ctx,hz*2.15,now,.038,.012,.75,.002);
    return;
   }
   if(event==='merge'){
    const hz=330*2**(Math.floor(tier/5)+degrees[tier%5]/12);
    note(ctx,hz,now,.225,.05,1.015,.004);
    note(ctx,hz*1.5,now+.045,.29,.028,1,.005);
    note(ctx,hz*3,now+.045,.109,.008,1,.004);
    return;
   }
  }
  if(game==='golf'&&['strike','putt','bounce','splash'].includes(event)){
   const hz={strike:1740,putt:830,bounce:293,splash:530}[event];
   const strength=event==='bounce'?.51**step:1;
   note(ctx,hz*.34,now,.095,.044*strength,.46,.001);
   note(ctx,hz,now+.004,.048,.029*strength,.79,.001);
   if(event==='strike')note(ctx,hz*1.52,now,.092,.032,.87,.001);
   if(event==='splash')for(let i=0;i<5;i++)note(ctx,hz-i*66,now+i*.027,.145,.041,1.53);
   return;
  }
  if(game==='kickabout'){
   if(Object.hasOwn(footballHits,event))return footballImpact(ctx,event,step);
   if(event==='goal'){
    note(ctx,1318,now,.093,.044,1.08);
    note(ctx,1568,now+.103,.217,.045,.984);
    return;
   }
  }
  const [base,decay,sweep,partial,level]=voices[game];
  const tick=event==='tick';
  // A fast swipe may cross several cells in the same touch event.
  if(tick&&now-lastStep<.047)return;
  if(tick)lastStep=now;
  const down=event==='error',win=event==='win';
  const notes=win?[0,2,3,5]:down?[1,0]:event==='point'&&game==='rally'?[2,5]:event==='pair'?[0,3]:
    event==='bonus'?[0,2,4]:event==='undo'?[2,0]:[Math.min(6,Math.max(0,step))];
  const duration=win ? Math.max(.26,decay) : down ? .145 : tick ? Math.min(.09,decay) : decay;
  const volume=level*(tick ? .58 : down ? .74 : 1);
  notes.forEach((degree,i)=>{
   const pitch=degrees[degree%5]+12*Math.floor(degree/5);
   const hz=base*(down ? .68 : 1)*2**(pitch/12),at=now+i*(win ? .09 : game==='jade' ? .04 : .067);
   const glide=down ? .75 : win ? 1 : sweep;
   note(ctx,hz,at,duration,volume,glide);
   note(ctx,hz*partial,at,duration*.57,volume*.25,glide);
  });
 }catch{ /* A missing or interrupted audio device must never affect play. */ }
}
globalThis.canopySound={enabled:()=>active,context,play,onChange:fn=>listeners.add(fn)};
