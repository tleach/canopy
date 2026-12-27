// One independent random stream per attempt. Replaying a puzzle and repeating
// the same swaps yields the same fruit, including on a different offline phone.
import {createBoard,stable,validBoard,reshuffle,play,options,hint} from './orchard-engine.js';

const cells=Array.from({length:49},(_,i)=>i);
const around=cells.map(i=>cells.filter(j=>Math.abs(i%7-j%7)+Math.abs(Math.floor(i/7)-Math.floor(j/7))===1));
const kinds=['plot','frost','blossom','vine','honey'];
const palette=['apple','orange','lemon','pear','blueberry','grape'];
const int=x=>Number.isSafeInteger(x)&&x>=0;
export const orchards=['Apple Green','Blossom Lane','Citrus Grove','Willow Walk','Honey Hill',
 'Packing Yard','Mill Brook','Orchard Gate','Sunset Vale','Golden Ridge'];
export function district(n){return orchards[Math.floor((n-1)/10)]||'Beyond the ridge';}
export function today(date=new Date()){
 return date.getUTCFullYear()*10000+(date.getUTCMonth()+1)*100+date.getUTCDate();
}
function stream(seed){
 const state={seed:seed>>>0};
 state.next=()=>{
  let v=state.seed=(state.seed+0x6d2b79f5)>>>0;
  v=Math.imul(v^v>>>15,v|1);
  v^=v+Math.imul(v^v>>>7,v|61);
  return ((v^v>>>14)>>>0)/4294967296;
 };
 return state;
}
function permute(array,rng){
 const order=array.slice();
 for(let j=order.length-1;j>0;j--){
  const k=Math.floor(rng()*(j+1));
  [order[k],order[j]]=[order[j],order[k]];
 }
 return order;
}
export const rules={
 plot:'Match on each sunlit square or hit it with a power.',
 basket:'Clear fruit below each basket to drop it off the bottom.',
 blossom:'Match on or beside a bud twice to grow a blossom.',
 frost:'Match on ice to crack it. Thick ice needs two hits.',
 vine:'Vines pin fruit in place. Match on or beside them to free it.',
 honey:'Match on or beside honey each move to stop it spreading.',
 conveyor:'The belt moves once per turn and wraps around.',
 portal:'Fruit falls into a blue ring and out of the other column.',
 market:'Play all ten moves to advance. The score and power goals earn extra stars.'
};
export const skillNames={
 four:'Make a line of four',special:'Create a special fruit',double:'Make two matches with one swap',
 bee:'Make a 2×2 square',chain:'Trigger two powers in the same wave',cascade:'Reach a three-wave cascade',
 two:'Clear two marked squares in one move',power:'Activate a special fruit',twice:'Make two specials in one round',
 big:'Score 250 points in one move'
};
export const labels={plot:'sunlit plots',basket:'baskets',blossom:'blossoms',vine:'vines',frost:'frosted squares',honey:'honey patches'};

// Each block contains four challenges and a bonus board. Revisit mechanics
// with a different partner, rather than piling every obstacle onto one board.
const chapters=[
 ['orders','four','double','bee'],
 ['plot','basket','plot fruit','basket plot'],
 ['blossom','ice','blossom fruit','ice plot'],
 ['basket ice','blossom basket','ice fruit','blossom plot'],
 ['plot fruit','basket fruit','blossom ice','plot ice'],
 ['basket plot','ice fruit','basket blossom','plot blossom fruit'],
 ['ice plot','blossom basket','basket ice fruit','blossom ice plot'],
 ['vine','vine fruit','honey','vine plot'],
 ['honey fruit','vine basket','honey ice','vine blossom'],
 ['honey plot','vine ice','honey basket','vine blossom plot'],
 ['belt fruit','belt plot','belt basket','belt ice fruit'],
 ['portal basket','portal plot','portal basket fruit','belt blossom'],
 ['belt vine','portal ice','belt honey','portal basket plot'],
 ['belt basket plot','portal blossom','belt ice vine','portal basket ice'],
 ['portal belt fruit','belt honey plot','portal vine plot','portal belt basket'],
 ['basket blossom ice','belt vine fruit','portal honey basket','portal belt plot'],
 ['portal basket vine','belt ice plot','portal honey fruit','portal belt blossom'],
 ['belt honey blossom','portal basket ice','belt vine plot','portal belt ice fruit'],
 ['portal plot basket','belt honey ice','portal vine blossom','portal belt basket fruit'],
 ['belt blossom vine','portal basket honey','portal belt ice plot','portal belt basket blossom']
];
const cutouts=[[0,6,42,48],[0,1,7,5,6,13],[14,20,28,34],[0,6,22,26,42,48],
 [0,1,5,6,42,43,47,48],[7,13,35,41],[0,6,16,18,30,32],[3,21,27,45]];
const marketPairs=[[1,2],[1,3],[3,3],[4,1],[4,3],[4,4],[5,5],[5,1],[5,3],[4,5]];

function classicOrder(level){
 const n=level-3,offset=level<3?0:Math.floor(n/4);
 const pattern=level===1?[0,1]:level===2?[2,3]:[[4,5,0],[1,2,4],[2,3,0],[1,3,5]][n%4];
 return pattern.map((f,i)=>({fruit:(f+offset)%6,
  amount:level<=2?6+2*level:level%5===0?9:Math.min(14,8+Math.floor(level/2))-(i===2?2:0)}));
}
function columns(holes){
 return cells.slice(0,7).map(x=>cells.filter(i=>i%7===x&&!holes.includes(i)));
}
export function design(level,day=0,legacy=false){
 if(!int(level)||level<1||!int(day))throw RangeError('Invalid orchard');
 const seed=(day?Math.imul(day,0xa531bb1f):Math.imul(level,0x8da6b343)^Math.floor(level/4294967296))>>>0;
 const {next:rng}=stream(seed);
 const draw=n=>Math.floor(rng()*n);
 const stage=day?21+draw(76):level;
 const market=!legacy&&!day&&level%5===0;
 const act=stage-1;
 let recipe=chapters[Math.floor(act/5)]?.[act%5]||'';
 if(day||stage>100){
  const pool=chapters.slice(day?4:12).flat();
  recipe=pool[draw(pool.length)];
 }
 if(legacy||market)recipe='';
 const tags=recipe.split(' '),has=k=>tags.includes(k);
 const hasBelt=has('belt'),hasPortal=has('portal');
 const holes=legacy||market||stage<21||stage>25&&draw(5)===0?[]:cutouts[draw(cutouts.length)].slice();
 const lanes=columns(holes),portal={};
 if(hasPortal){
  // Exchange the lower halves of two gravity paths, leaving both exits live.
  const pair=permute([1,2,4,5],rng),x=pair[0],y=pair.find(c=>Math.abs(x-c)>1);
  const a=lanes[x],b=lanes[y],cut=draw(2)?21:28;
  const ia=a.findIndex(i=>i>=cut),ib=b.findIndex(i=>i>=cut);
  portal[a[ia-1]]=portal[b[ib-1]]='in';
  portal[a[ia]]=portal[b[ib]]='out';
  lanes[x]=a.slice(0,ia).concat(b.slice(ib));
  lanes[y]=b.slice(0,ib).concat(a.slice(ia));
 }
 const conveyor=[],belt={};
 if(hasBelt){
  const rows=permute([1,2,3,4,5],rng).map(y=>cells.slice(y*7,y*7+7).filter(i=>!holes.includes(i)));
  const path=rows.find(r=>r.every(i=>!portal[i]))||rows[0];
  const dir=draw(2)?1:-1;
  for(const i of path)belt[i]=dir;
  conveyor.push(dir===1?path:path.slice().reverse());
 }
 const baskets=[];
 if(has('basket')){
  const starts=permute(lanes.map(l=>l[stage<=10?2:1]),rng).sort((a,b)=>Number(!!belt[a])-Number(!!belt[b]));
  if(hasPortal)starts.sort((a,b)=>Number(lanes[b%7].some(i=>portal[i]))-Number(lanes[a%7].some(i=>portal[i])));
  baskets.push(...starts.slice(0,stage<14?1:stage<41?1+draw(2):2));
 }
 const terrain={},goals=[];
 const available=permute(cells.filter(i=>!holes.includes(i)&&!baskets.includes(i)&&!belt[i]&&!portal[i]),rng);
 // Avoid corners on early missions and distribute targets over the board.
 if(stage<36)available.sort((a,b)=>around[b].length-around[a].length);
 const multi=tags.length>1,hard=stage>75;
 for(const kind of kinds){
  if(!has(kind)&&!(kind==='frost'&&has('ice')))continue;
  const size=kind==='plot'?(multi?4:5)+(stage>=21?2:0)+Number(hard):
   kind==='frost'?(multi?4:6)+Number(hard):kind==='blossom'?(multi?3:4):
   kind==='honey'?(multi?3:4):4+Number(hard);
  for(let j=0;j<size;j++){
   const i=available.shift();
   terrain[i]={kind,left:kind==='blossom'||kind==='frost'&&stage>=16&&j%3===0?2:1};
  }
  goals.push({kind,amount:size});
 }
 if(baskets.length)goals.push({kind:'basket',amount:baskets.length});
 if(legacy||!day&&level<=4)goals.push(...classicOrder(level));
 else if(has('fruit')){
  const colors=permute([0,1,2,3,4,5],rng);
  const count=goals.length?1:2;
  for(let i=0;i<count;i++)goals.push({fruit:colors[i],amount:stage<20?9:12+draw(3)});
 }
 const moves=market?10:stage<=2?20:legacy?22:stage<=10?22:stage<=20?23:stage<=40?24:stage<=70?23:22;
 const target=market?1100+Math.min(6,Math.floor(stage/10))*100:stage<5?700+100*(stage-1):
   900+Math.min(8,Math.floor(stage/11))*100+100*(goals.length-1);
 const skill=market?'chain':legacy?'special':!day&&level<=4?['special','four','double','bee'][level-1]:
   ['power','cascade','twice','double','big',...(Object.keys(terrain).length?['two']:[])][draw(Object.keys(terrain).length?6:5)];
 const mechanics=[...goals.filter(g=>g.kind).map(g=>g.kind),...hasPortal?['portal']:[],...hasBelt?['conveyor']:[]];
 const notes=legacy?'Finish your saved fruit order.':market?rules.market:!day&&level<=4?
  ['Swap neighbours to match three or more.','Four in a line makes a row or column clearer.',
   'Try one swap that makes two matches.','Match a 2×2 square to create a bee.'][level-1]:
  rules[mechanics.at(-1)]||'Fill the fruit order.';
 return {level,day,legacy,seed,goals,market,skill,target,moves,holes,lanes,portal,belt,conveyor,baskets,terrain,mechanics,notes};
}

function marked(g,kind){
 return Object.values(g.terrain).filter(t=>t.kind===kind).length;
}
export function remaining(g,goal){
 if(goal.kind==='basket')return g.board.filter(t=>t===36).length;
 if(goal.kind)return marked(g,goal.kind);
 return Math.max(0,goal.amount-g.counts[goal.fruit]);
}
export const complete=(g,d)=>d.market?g.turns>=d.moves:d.goals.every(o=>!remaining(g,o));
export const rating=(g,d)=>complete(g,d)?1+Number(g.score>=d.target)+Number(g.skill):0;
export const goalName=o=>o.kind?labels[o.kind]:palette[o.fruit];
export const goalText=d=>d.market?'Play all '+d.moves+' moves to advance':
 d.goals.map(o=>o.kind?o.amount+' '+(o.amount===1?labels[o.kind].slice(0,-1):labels[o.kind]):
  o.amount+' '+(o.fruit===4?'blueberries':palette[o.fruit]+'s')).join(' · ');

function touch(cleared,i){return cleared.has(i)||around[i].some(j=>cleared.has(j));}
function progress(g,wave,orders){
 const hits=new Set(wave.cleared.concat(wave.created));
 wave.grown=[];wave.touched=[];wave.reaped=[];
 for(const [key,t] of Object.entries(g.terrain)){
  const i=Number(key);
  if(!(t.kind==='plot'||t.kind==='frost'?hits.has(i):touch(hits,i)))continue;
  wave.touched.push(i);
  if(t.kind==='honey')wave.honey=true;
  if(--t.left>0)continue;
  if(t.kind==='blossom'){
   // A ripe blossom contributes a fruit of the most-needed kind.
   const fruit=orders.find(o=>g.counts[o.fruit]<o.amount)?.fruit??wave.before[i]%6;
   g.counts[fruit]++;wave.grown.push(i);wave.score+=30;
  }
  delete g.terrain[key];wave.reaped.push(i);
 }
 wave.terrain=copyTerrain(g.terrain);
}
function copyTerrain(t){
 return Object.fromEntries(Object.entries(t).map(([i,s])=>[i,{...s}]));
}
function spread(g,d,rng){
 const patches=Object.keys(g.terrain).map(Number).filter(i=>g.terrain[i].kind==='honey');
 if(!patches.length||patches.length>=8)return;
 const neighbours=[...new Set(patches.flatMap(i=>around[i]))].filter(i=>
  g.board[i]>=0&&g.board[i]<36&&!g.terrain[i]&&!d.belt[i]&&!d.portal[i]);
 if(!neighbours.length)return;
 const i=neighbours[Math.floor(rng()*neighbours.length)];
 g.terrain[i]={kind:'honey',left:1};
 return i;
}
export function context(g,d){
 const orders=d.goals.filter(o=>!o.kind);
 const adjacent=i=>['vine','honey','blossom'].includes(g.terrain[i]?.kind);
 const below=d.lanes.map(l=>l.slice(l.findIndex(i=>g.board?.[i]===36)+1)).filter((l,i)=>l.length<d.lanes[i].length).flat();
 return {holes:d.holes,lanes:d.lanes,conveyor:d.conveyor,baskets:d.baskets,legacy:d.legacy,
  locked:i=>g.terrain[i]?.kind==='vine',
  weight(i,tile){
   let weight=orders.some(o=>o.fruit===tile%6&&g.counts[o.fruit]<o.amount)?5:0;
   if(g.terrain[i])weight+=g.terrain[i].kind==='honey'?15:12;
   for(const j of around[i])if(adjacent(j))weight+=g.terrain[j].kind==='honey'?10:6;
   if(below.includes(i))weight+=9;
   return weight;
  },
  onClear(w){progress(g,w,orders);}
 };
}
function lesson(d){
 // Fill the gaps in these motifs with a single swipe. Random neighbours
 // are checked as well, so nothing triggers before the player's move.
 const {level}=d;
 if(d.day||d.legacy)return;
 if(level===2)return {22:2,23:3,24:2,25:2,16:2};
 if(level===3)return {15:4,16:5,17:4,22:5,23:4,24:5};
 if(level===4)return {16:1,17:1,23:1,24:3,25:1};
 if(d.market){
  const [a,b]=marketPairs[(Math.floor(level/5)-1)%marketPairs.length];
  // Turn or reflect the paired powers around the market, giving each
  // festival a different place and direction to aim the first shot.
  const market=level/5-1;
  const [dx,dy]=[[1,0],[0,1],[-1,0],[0,-1]][market%4];
  const x=market?2+market%3:3,y=market?2+Math.floor(market/2)%3:3;
  const pivot=x+7*y,line=dx+7*dy,across=(dy-7*dx)*(market%3===1?-1:1);
  const colour=(market+1)%6;
  return {[pivot-line]:colour,[pivot-2*line]:colour,[pivot]:6*a+(colour+1)%6,[pivot+across]:6*b+colour};
 }
}
// The first deal in each orchard was play-tested for the length and difficulty
// of its opening. The saved stream carries on independently after that.
const openings=[
 0,1,0,0,0,2,1,1,1,0,
 2,3,3,0,0,0,0,0,0,0,
 1,0,0,2,0,1,0,6,1,0,
 0,6,1,5,0,10,0,2,0,0,
 1,2,1,1,0,1,3,1,0,0,
 0,0,0,0,0,3,0,0,3,0,
 11,1,1,0,0,1,4,0,2,0,
 0,2,0,0,0,0,0,1,10,0,
 1,0,0,21,0,0,0,3,0,0,
 1,2,0,0,0,17,1,5,0,0,
];
function deal(d,attempt,salt){
 const {level,day}=d;
 const rng=stream(d.seed^Math.imul(salt,0x77bd3e17));
 const g={version:2,level,day,attempt,turns:0,score:0,counts:Array(6).fill(0),sun:0,shuffled:false,
  left:d.moves,terrain:copyTerrain(d.terrain),skill:false,specials:0,bestCombo:0,bestWave:0};
 const ctx=context(g,d);
 ctx.preset=lesson(d);
 for(let i=0;i<24;i++){
  g.board=createBoard(rng.next,ctx);
  if(!g.board)continue;
  const starts=options(g.board,context(g,d));
  const skill=d.skill;
  if(!day&&level>=2&&level<=4&&!starts.some(w=>skill==='double'?w.double:w.shapes.includes(skill)))continue;
  if(d.market&&!starts.some(w=>w.combo))continue;
  if(starts.length>=3||i>=10)break;
 }
 if(!g.board)throw Error('No playable opening for orchard '+level);
 g.seed=rng.seed;
 return g;
}
// Check daily and endless deals with the same strategy the player can ask for.
// This takes place only at board creation and never changes a move or refill.
function trialTurns(g,d){
 const trial={...g,board:g.board.slice(),counts:g.counts.slice(),terrain:copyTerrain(g.terrain)};
 while(trial.left&&trial.turns<50&&!complete(trial,d)){
  const pair=hint(trial.board,context(trial,d));
  if(!pair||!move(trial,d,...pair))return 0;
 }
 return complete(trial,d)?trial.turns:0;
}
export function fresh(level,day=0,attempt=0){
 const d=design(level,day);
 if(!day&&(level<=100||d.market))return deal(d,attempt,(openings[level-1]||0)+attempt);
 const restart=day?0:attempt;
 let best,turns=-1;
 for(let salt=0;salt<6;salt++){
  const candidate=deal(d,restart,salt+restart*6),length=trialTurns(candidate,d);
  if(length>=8)return candidate;
  if(length>turns){best=candidate;turns=length;}
 }
 return best;
}
export function stageFor(g){return design(g.level,g.day,!!g.legacy);}
export function restore(g){
 if(!g||![g.level,g.score,g.turns,g.left,g.sun].every(int)||!g.level||g.level>=Number.MAX_SAFE_INTEGER-1||g.sun>=3||
    !Array.isArray(g.counts)||g.counts.length!==6||!g.counts.every(int)||typeof g.shuffled!=='boolean')return null;
 if(!g.version){
  // Keep already played rounds on their original orders and line-only rules.
  if(!stable(g.board,{legacy:true}))return null;
  if(!g.turns&&!g.shuffled&&!g.score&&g.left)return fresh(g.level);
  g={...g,version:2,legacy:true,day:0,attempt:0,seed:design(g.level).seed,terrain:{},skill:false,specials:0,bestCombo:0,bestWave:0};
 }
 if(g.version!==2||![g.day,g.attempt,g.seed,g.specials,g.bestWave,g.bestCombo].every(int)||
   (g.finishBonus!=null&&!int(g.finishBonus))||!g.terrain||typeof g.terrain!=='object'||typeof g.skill!=='boolean')return null;
 const d=stageFor(g);
 for(const [cell,t] of Object.entries(g.terrain)){
  if(!cells.includes(+cell)||d.holes.includes(+cell)||!t||!int(t.left)||!t.left||t.left>2||
    (t.kind==='honey'?!d.mechanics.includes('honey'):!t.kind||t.kind!==d.terrain[cell]?.kind))return null;
 }
 const ctx=context(g,d);
 if(!stable(g.board,ctx))return null;
 if(!validBoard(g.board,ctx)&&!shuffle(g,d,false))return null;
 return g;
}
export function shuffle(g,d,spend=true){
 if(spend&&g.shuffled)return false;
 const rng=stream(g.seed);
 const next=reshuffle(g.board,rng.next,context(g,d));
 if(!next)return false;
 g.board=next;g.seed=rng.seed;
 if(spend)g.shuffled=true;
 return true;
}
function checkSkill(g,d,result){
 const [w]=result.waves;
 switch(d.skill){
  case 'double':return w.double;
  case 'special':return w.created.length>0;
  case 'twice':return g.specials>=2;
  case 'two':return new Set(result.waves.flatMap(w=>w.reaped)).size>=2;
  case 'power':return result.waves.some(w=>w.activated.length);
  case 'chain':return result.waves.some(w=>w.activated.length>=2);
  case 'cascade':return result.waves.length>=3;
  case 'big':return result.score>=250;
  default:return w.shapes.includes(d.skill);
 }
}
// Resolving a move is atomic. The saved state is always the settled board,
// even if the app is suspended in the middle of an animation.
export function move(g,d,a,b,relaxed=false){
 if(complete(g,d)||(!relaxed&&!g.left))return null;
 const rng=stream(g.seed),ctx=context(g,d);
 const before=copyTerrain(g.terrain);
 const result=play(g.board,a,b,rng.next,ctx);
 if(!result)return null;
 const {waves,counts,score,board}=result;
 g.board=board;g.turns++;g.score+=score;
 if(!relaxed||d.market)g.left--;
 counts.forEach((n,i)=>g.counts[i]+=n);
 if(d.mechanics.includes('honey')&&!waves.some(w=>w.honey))result.spread=spread(g,d,rng.next);
 g.seed=rng.seed;
 g.specials+=waves[0].created.length;
 g.bestCombo=Math.max(score,g.bestCombo);g.bestWave=Math.max(g.bestWave,waves.length);
 result.newSkill=!g.skill&&checkSkill(g,d,result);
 g.skill||=result.newSkill;
 if(!d.market&&waves.length>1){
  g.sun=(g.sun+1)%3;
  if(!g.sun){
   if(relaxed)g.score+=100;else g.left+=2;
   result.sun=true;
  }
 }
 if(!relaxed&&!d.market&&complete(g,d)){
  g.finishBonus=g.left*40;
  g.score+=g.finishBonus;
 }
 result.terrain=before;
 return result;
}
