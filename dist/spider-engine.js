// Spider uses two decks. The last card in a column or in the stock is on top.
// id distinguishes physical copies even when all eight runs share one suit.
export const suits=Object.freeze(['S','H','C','D']);
const mode=n=>n===1||n===2||n===4;
const column=i=>Number.isInteger(i)&&i>=0&&i<10;
const top=pile=>pile[pile.length-1];
const suited=(above,below)=>above.suit===below.suit&&above.rank+1===below.rank;
const suitFor=(id,count)=>suits[Math.floor(id/13)%count];

export function deal(suitCount=1,seed=Math.floor(Math.random()*2**32)){
 if(!mode(suitCount))suitCount=1;
 seed=seed>>>0;
 const stock=Array.from({length:104},(_,id)=>({
  id,rank:id%13+1,suit:suitFor(id,suitCount),up:false
 }));
 // Seeded Fisher-Yates uses the same generator as Canopy's Klondike.
 let x=seed;
 for(let i=stock.length-1;i>0;i--){
  x=(x+0x6d2b79f5)>>>0;
  let n=Math.imul(x^x>>>15,1|x);
  n^=n+Math.imul(n^n>>>7,61|n);
  const j=Math.floor(((n^n>>>14)>>>0)*(i+1)/2**32);
  [stock[i],stock[j]]=[stock[j],stock[i]];
 }
 const columns=Array.from({length:10},()=>[]);
 for(let i=0;i<54;i++)columns[i%10].push(stock.pop());
 for(const pile of columns)top(pile).up=true;
 return {suitCount,seed,moves:0,columns,stock,completed:[]};
}

function movable(pile,index){
 if(!Number.isInteger(index)||index<0||index>=pile.length||!pile[index].up)return false;
 for(let i=index+1;i<pile.length;i++){
  if(!pile[i].up||!suited(pile[i],pile[i-1]))return false;
 }
 return true;
}

export function draggable(state,from,index){
 return column(from)&&movable(state.columns[from],index);
}

export function won(state){
 return state.completed.length===8;
}

export function legal(state,move){
 if(!move||won(state))return false;
 const {type,from,index,to}=move;
 if(type==='deal')return state.stock.length>=10&&state.columns.every(pile=>pile.length>0);
 if(type!=='move'||from===to||!column(to)||!draggable(state,from,index))return false;
 const target=top(state.columns[to]);
 // Any suit may receive the next smaller rank. Only suited runs move together.
 return !target||(target.up&&target.rank===state.columns[from][index].rank+1);
}

function complete(pile){
 const i=pile.length-13;
 return i>=0&&pile[i].rank===13&&movable(pile,i);
}

function settle(pile,completed){
 while(pile.length){
  if(!top(pile).up)pile[pile.length-1]={...top(pile),up:true};
  if(!complete(pile))break;
  completed.push(top(pile).suit);
  pile.length-=13;
 }
}

// Treat a row, any runs cleared by it, and all exposed cards as one undo step.
// The previous state and every card in it remain untouched.
export function apply(state,move){
 if(!legal(state,move))return state;
 const columns=state.columns.map(pile=>pile.slice());
 const stock=state.stock.slice(),completed=state.completed.slice();
 if(move.type==='deal'){
  for(const pile of columns)pile.push({...stock.pop(),up:true});
 }else{
  const {from,index,to}=move;
  columns[to].push(...columns[from].splice(index));
 }
 for(const pile of columns)settle(pile,completed);
 return {...state,moves:state.moves+1,columns,stock,completed};
}

// Rank only visible information. Prefer finishing a run and turning cards over.
// Give dealing priority over splitting a good run without exposing anything.
export function hints(state,previous){
 const choices=[];
 if(won(state))return [];
 for(const [from,pile] of state.columns.entries()){
  for(let index=pile.length-1;index>=0&&movable(pile,index);index--){
   const first=pile[index],below=pile[index-1],len=pile.length-index;
   const breaksRun=below?.up&&suited(first,below);
   const reveals=below&&!below.up;
   const freesSlot=index===0;
   const clearsSource=below?.up&&below.rank===1&&complete(pile.slice(0,index));
   // Uncovering a useful landing is preferable to shuttling a card
   // between two interchangeable destinations.
   const opens=below?.up&&state.columns.some((other,i)=>i!==from&&
     other.some((c,j)=>c.up&&suited(c,below)&&movable(other,j)&&
        (!other[j-1]?.up||!suited(c,other[j-1]))));
   for(const [to,dst] of state.columns.entries()){
    if(!dst.length&&!index)continue; // Relocating a whole column changes no options.
    const move={type:'move',from,index,to};
    if(!legal(state,move))continue;
    const joins=dst.length>0&&suited(first,top(dst));
    const clearsTarget=joins&&top(pile).rank===1&&complete(dst.concat(pile.slice(index)));
    // Keep an immediate reversal available only as a last resort.
    const reverses=previous?.columns?.[to]?.length===dst.length+len&&
      previous.columns[to][dst.length]?.id===first.id&&previous.columns[from]?.length===index;
    const score=(clearsSource||clearsTarget?1000:0)+(reveals?180:0)+
      (joins?85:0)+(freesSlot?44:0)+(opens?32:0)-(breaksRun?120:0)+len-(reverses?2000:0);
    choices.push({score,move});
   }
  }
 }
 if(legal(state,{type:'deal'}))choices.push({score:16,move:{type:'deal'}});
 return choices.sort((a,b)=>b.score-a.score).map(c=>c.move);
}

// Rebuild clean objects from storage. Account for all 104 physical cards,
// including every rank of each collected suit, and check that hidden cards
// still occupy the exact positions in which the saved seed dealt them.
export function restore(value){
 try{
  const s=typeof value==='string'?JSON.parse(value):value;
  if(!s||!mode(s.suitCount)||!Number.isInteger(s.seed)||s.seed!==(s.seed>>>0)||
     !Number.isSafeInteger(s.moves)||s.moves<0||
     !Array.isArray(s.columns)||s.columns.length!==10||
     !Array.isArray(s.stock)||s.stock.length>50||s.stock.length%10||
     !Array.isArray(s.completed)||s.completed.length>8)return null;
  const {suitCount,seed,moves}=s;
  if(moves<(50-s.stock.length)/10)return null;
  const start=deal(suitCount,seed),seen=new Set(),counts=new Uint8Array(13*suitCount);
  let turned=0;
  for(const suit of s.completed){
   const i=suits.indexOf(suit);
   if(i<0||i>=suitCount)return null;
   for(let rank=0;rank<13;rank++)counts[i*13+rank]++;
  }
  function card(c){
   if(!c||!Number.isInteger(c.id)||c.id<0||c.id>=104||seen.has(c.id)||
      c.rank!==c.id%13+1||c.suit!==suitFor(c.id,suitCount)||typeof c.up!=='boolean')return null;
   seen.add(c.id);
   counts[c.id%counts.length]++;
   return {id:c.id,rank:c.rank,suit:c.suit,up:c.up};
  }
  const stock=[],columns=[];
  for(const c of s.stock){
   const checked=card(c);
   if(!checked||checked.up||checked.id!==start.stock[stock.length].id)return null;
   stock.push(checked);
  }
  for(const pile of s.columns){
   if(!Array.isArray(pile)||pile.length>104||pile.length&&!top(pile)?.up)return null;
   const clean=[],original=start.columns[columns.length];
   for(const c of pile){
    const checked=card(c);
    if(!checked)return null;
    if(!checked.up&&(top(clean)?.up||original[clean.length]?.id!==c.id||original[clean.length].up))return null;
    clean.push(checked);
   }
   turned+=original.length-1-clean.filter(c=>!c.up).length;
   if(complete(clean))return null;
   columns.push(clean);
  }
  if(!counts.every(n=>n===8/suitCount)||turned>moves+s.completed.length)return null;
  return {suitCount,seed,moves,columns,stock,completed:s.completed.slice()};
 }catch{
  return null;
 }
}
