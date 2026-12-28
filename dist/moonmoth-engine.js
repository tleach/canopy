// Garden cells are indexed from the upper left. Movement is continuous between
// neighbouring cells, with decisions made when an insect reaches their centre.
export const W=15,H=19;
export const DIR=[-W,1,W,-1]; // up, right, down, left
const SIZE=W*H,START=(H-4)*W+7,HOMES=[3*W+3,3*W+11,9*W+7,5*W+7];
const TICK=1/120;
export const lightTime=stage=>Math.max(4.6,9.2-stage*.4);
function random(s){
 s.seed=(Math.imul(s.seed,1664525)+1013904223)>>>0;
 return s.seed/4294967296;
}
function shuffle(s,list){
 for(let i=list.length-1;i>0;i--){
  const j=Math.floor(random(s)*(i+1));
  [list[i],list[j]]=[list[j],list[i]];
 }
 return list;
}
const moves=(s,at)=>[0,1,2,3].filter(d=>s.open[at+DIR[d]]===1);
function garden(s){
 // Start with a connected spanning tree. Braid its dead ends into loops so
 // the moth always has an escape route before the first lantern is lit.
 const edges=[],parent=[];
 for(let y=1;y<H;y+=2)for(let x=1;x<W;x+=2){
  const i=y*W+x;s.open[i]=1;parent[i]=i;
  if(x<W-2)edges.push([i,i+2]);
  if(y<H-2)edges.push([i,i+2*W]);
 }
 function root(i){while(parent[i]!==i)i=parent[i];return i;}
 for(const [a,b] of shuffle(s,edges)){
  const u=root(a),v=root(b);
  if(u!==v){s.open[(a+b)/2]=1;parent[u]=v;}
 }
 for(const [a,b] of edges){
  if(a===START||b===START||moves(s,a).length<2||moves(s,b).length<2)s.open[(a+b)/2]=1;
 }
 const walls=edges.map(([a,b])=>(a+b)/2).filter(i=>!s.open[i]);
 for(const i of walls.splice(0,Math.max(0,7-s.stage)))s.open[i]=1;
 s.food=s.open.slice();s.food[START]=0;
 // Each quadrant has a light and a nearby flower gate. Gates only add paths.
 for(let q=0;q<4;q++){
  const left=!(q&1),top=q<2;
  const xs=left?[1,3,5]:[9,11,13],ys=top?[1,5,7]:[11,13,17];
  const lamp=ys[Math.floor(random(s)*3)]*W+xs[Math.floor(random(s)*3)];
  s.food[lamp]=2;
  const near=walls.filter(i=>(i%W<7)===left && (i<9*W)===top);
  const gate=near[0]??walls[0];
  if(gate!==undefined){
   s.gates.push({gate,lamp});
   walls.splice(walls.indexOf(gate),1);
  }
 }
 s.left=s.food.filter(Boolean).length;
 s.total=s.left;
}
const actor=at=>({at,dir:-1,progress:0});
function ready(s){
 s.phase='ready';s.queue=-1;
 s.moth=actor(START);
 s.bats=HOMES.slice(0,s.stage<3?2:s.stage<7?3:4).map(at=>({...actor(at),sleep:0}));
 s.power=0;s.chain=0;s.grace=2;s.clock=0;
}
export function create(seed=Math.random()*4294967296,stage=1){
 const s={version:1,seed:seed>>>0,stage,lives:3,score:0,food:[],open:Array(SIZE).fill(0),gates:[],carry:0};
 garden(s);ready(s);
 return s;
}
export function next(s){
 if(s.phase!=='clear')return false;
 const g=create(s.seed,s.stage+1);
 g.score=s.score;g.lives=Math.min(3,s.lives+1);
 Object.assign(s,g);return true;
}
export function position(a){
 const x=a.at%W,y=Math.floor(a.at/W);
 return [x+(a.dir===1?1:a.dir===3?-1:0)*a.progress,y+(a.dir===2?1:a.dir===0?-1:0)*a.progress];
}
export function steer(s,d){
 if(!Number.isInteger(d)||d<0||d>3||!['ready','fly'].includes(s.phase))return false;
 const a=s.moth;
 if(s.phase==='ready'){
  if(!s.open[a.at+DIR[d]])return false;
  s.phase='fly';
 }
 if(a.progress && d===(a.dir+2)%4){
  a.at+=DIR[a.dir];a.progress=1-a.progress;a.dir=d;s.queue=-1;
 }else s.queue=d;
 return true;
}
function heading(s,a){
 const options=moves(s,a.at);
 if(options.includes(s.queue)){
  a.dir=s.queue;s.queue=-1;
 }else if(!options.includes(a.dir)){
  const next=options.filter(d=>d!==(a.dir+2)%4);
  if(next.length===1 && a.dir>=0)a.dir=next[0];
  // Stop at a fork with no valid input. A still moth waits for a new swipe.
  else a.dir=-1;
 }
}
function distances(s,target){
 const map=Array(SIZE).fill(Infinity),queue=[target];map[target]=0;
 for(let n=0;n<queue.length;n++){
  const here=queue[n];
  for(const dir of moves(s,here)){
   const i=here+DIR[dir];
   if(map[i]===Infinity){map[i]=map[here]+1;queue.push(i);}
  }
 }
 return map;
}
function hunt(s,a,i){
 // Bats search in pulses. The second tries to cut off the next corner,
 // and the third patrols the dark side of the garden.
 const choices=shuffle(s,moves(s,a.at)),flee=s.power>0;
 const forward=choices.filter(d=>d!==(a.dir+2)%4);
 const options=flee||!forward.length?choices:forward;
 let target=s.moth.at;
 if(i===1&&s.moth.dir>=0&&!flee){
  for(let j=0;j<3 && s.open[target+DIR[s.moth.dir]];j++)target+=DIR[s.moth.dir];
 }
 if(!flee && (s.clock+3*i)%13<(i===2?8:s.stage<3?6:4))target=HOMES[i];
 const map=distances(s,target);
 if(!flee && random(s)<Math.max(.10,.66-s.stage*.066))a.dir=options[0];
 else a.dir=options.sort((x,y)=>(map[a.at+DIR[x]]-map[a.at+DIR[y]])*(flee?-1:1))[0];
}
function move(s,a,amount,turn,arrive){
 if(!a.progress)turn();
 if(a.dir<0)return;
 a.progress+=amount;
 if(a.progress>=1-1e-10){
  const rest=Math.max(0,a.progress-1);
  a.at+=DIR[a.dir];a.progress=0;
  if(arrive)arrive();
  if(rest>1e-9){turn();if(a.dir>=0)a.progress=rest;}
 }
}
function gather(s,events){
 const at=s.moth.at,value=s.food[at];if(!value)return;
 s.left--;s.food[at]=0;
 if(value===2){
  s.power=lightTime(s.stage);s.chain=0;s.score+=50;
  const link=s.gates.find(g=>g.lamp===at);
  if(link)s.open[link.gate]=1;
  events.push({type:'light',at,gate:link?.gate,points:50});
 }else{
  s.score+=10;events.push({type:'collect',at,points:10});
 }
 if(s.left===0){
  s.phase='clear';s.score+=250;events.push({type:'win',at,points:250});
 }
}
function tick(s,events){
 s.clock+=TICK;s.grace=Math.max(0,s.grace-TICK);s.power=Math.max(0,s.power-TICK);
 const speed=4.5+Math.min(1.35,.15*(s.stage-1));
 move(s,s.moth,TICK*(speed+(s.power?.45:0)),()=>heading(s,s.moth),()=>gather(s,events));
 if(s.phase!=='fly')return;
 const [x,y]=position(s.moth);
 for(let i=0;i<s.bats.length;i++){
  const a=s.bats[i];
  if(a.sleep>0){a.sleep=Math.max(0,a.sleep-TICK);continue;}
  const pace=s.power?2.45:Math.min(5.21,1.82+s.stage*.28-i*.086);
  move(s,a,pace*TICK,()=>hunt(s,a,i));
  const [u,v]=position(a);
  if((x-u)**2+(y-v)**2>.59**2)continue;
  if(s.power>0){
   const points=100*(++s.chain);
   events.push({type:'catch',at:a.at,points});
   s.score+=points;s.bats[i]={...actor(HOMES[i]),sleep:s.power+1};
  }else if(!s.grace){
   s.lives--;events.push({type:'lose',at:s.moth.at});
   if(s.lives)ready(s);else s.phase='over';
   break;
  }
 }
}
export function step(s,seconds){
 const events=[];
 if(s.phase!=='fly'||!Number.isFinite(seconds)||seconds<=0)return events;
 s.carry+=Math.min(seconds,1);
 while(s.carry+1e-10>=TICK){
  s.carry=Math.max(0,s.carry-TICK);
  tick(s,events);
  if(s.phase!=='fly'){s.carry=0;break;}
 }
 return events;
}
// Rebuild all persisted values rather than trusting mutable saved references.
const int=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const range=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max;
export function restore(p){
 if(!p||p.version!==1||!int(p.stage,1,1e8)||!int(p.seed,0,4294967295)||
   !int(p.score,0,Number.MAX_SAFE_INTEGER)||!int(p.lives,0,3)||
   !['fly','ready','over','clear'].includes(p.phase)||(!p.lives)!==(p.phase==='over')||
   !int(p.queue,-1,3)||!range(p.clock,0,1e9)||!range(p.carry,0,TICK)||
   !range(p.power,0,lightTime(p.stage))||!range(p.grace,0,2)||!int(p.chain,0,4))return null;
 if(!Array.isArray(p.open)||p.open.length!==SIZE||!Array.isArray(p.food)||p.food.length!==SIZE)return null;
 for(let i=0;i<SIZE;i++){
  const edge=i<W||i>=SIZE-W||i%W===0||i%W===W-1;
  if(!int(p.open[i],0,edge?0:1)||!int(p.food[i],0,p.open[i]?2:0))return null;
 }
 if(!p.open[START]||!int(p.total,1,SIZE)||p.left!==p.food.filter(Boolean).length||
   p.left>p.total||(!p.left)!==(p.phase==='clear'))return null;
 const map=distances(p,START);
 if(p.open.some((v,i)=>v&&(!Number.isFinite(map[i])||moves(p,i).length<2)))return null;
 function read(a){
  if(!a||!int(a.at,0,SIZE-1)||!p.open[a.at]||!int(a.dir,-1,3)||!range(a.progress,0,1-Number.EPSILON/2))return null;
  if(a.progress && (a.dir===-1||!p.open[a.at+DIR[a.dir]]))return null;
  return {at:a.at,dir:a.dir,progress:a.progress};
 }
 const moth=read(p.moth),count=p.stage<3?2:p.stage<7?3:4;
 if(!moth||!Array.isArray(p.bats)||p.bats.length!==count||!Array.isArray(p.gates)||p.gates.length>4)return null;
 const bats=[],gates=[];
 for(const [i,v] of p.bats.entries()){
  const a=read(v);if(!a||!p.open[HOMES[i]]||!range(v.sleep,0,lightTime(p.stage)+1))return null;
  bats.push({...a,sleep:v.sleep});
 }
 for(const gate of p.gates){
  if(!gate||!int(gate.gate,0,SIZE-1)||!int(gate.lamp,0,SIZE-1)||!p.open[gate.lamp]||
    (p.food[gate.lamp]!==2&&p.food[gate.lamp]!==0)||!int(gate.gate,W,SIZE-W-1)||
    gate.gate%W===0||gate.gate%W===W-1||p.open[gate.gate]!==Number(!p.food[gate.lamp]))return null;
  gates.push({gate:gate.gate,lamp:gate.lamp});
 }
 const s={open:p.open.slice(),food:p.food.slice(),gates,moth,bats};
 for(const name of ['version','seed','stage','score','lives','clock','carry','queue','phase','power','chain','grace','left','total'])s[name]=p[name];
 return s;
}
