import {settings} from './alibi-cases.js';

export const bookSize=settings.length;
export const pairs=[[0,1],[0,2],[1,2]];
export const maxCase=999999;
const tables=new Map();
const index=(n,grid,row,col)=>grid*n*n+row*n+col;
export function address(n,k){
 return [Math.floor(k/(n*n)),Math.floor(k/n)%n,k%n];
}
export function group(n,k){
 const [grid,row,col]=address(n,k),range=Array.from({length:n},(_,i)=>i);
 return [range.map(c=>index(n,grid,row,c)),range.map(r=>index(n,grid,r,col))];
}
function permutations(a){
 if(!a.length)return [[]];
 return a.flatMap(k=>permutations(a.filter(v=>v!==k)).map(row=>[k,...row]));
}
// Every row of a world represents a person, location and item. The third
// grid is derived from the other two, so there are only (n!)² worlds.
export function possibilities(n){
 if(n!==3&&n!==4)throw RangeError('Unsupported case size');
 if(tables.has(n))return tables.get(n);
 const perms=permutations(Array.from({length:n},(_,i)=>i)),worlds=[];
 for(const rooms of perms)for(const things of perms){
  const marks=Array(n*n*3).fill(-1);
  const rows=rooms.map((place,i)=>[i,place,things[i]]);
  for(const row of rows)pairs.forEach(([a,b],i)=>{marks[index(n,i,row[a],row[b])]=1;});
  worlds.push({rows,marks});
 }
 tables.set(n,worlds);return worlds;
}
function culprit(world,lead){
 return world.rows.find(row=>row[lead.category]===lead.value);
}
export function accepts(world,clue,lead){
 const a=world.marks[clue.a]===1;
 if(clue.kind==='xor')return a!==(world.marks[clue.b]===1);
 if(clue.kind==='witness')return (a===clue.yes)===(culprit(world,lead)[0]!==clue.speaker);
 return a===clue.yes;
}
export function solve(n,clues,lead){
 return possibilities(n).filter(w=>clues.every(c=>accepts(w,c,lead)));
}
function generator(seed){
 return limit=>{
  seed=(Math.imul(1664525,seed)+1013904223)>>>0;
  return Math.floor(seed/4294967296*limit);
 };
}
function shuffle(items,draw){
 for(let i=items.length-1;i>0;i--){
  const j=draw(i+1);[items[i],items[j]]=[items[j],items[i]];
 }
 return items;
}
function cluesFor(n,world,lead,level,draw){
 const worlds=possibilities(n);
 const keys=world.marks.map((_,i)=>i),yes=keys.filter(k=>world.marks[k]===1);
 const no=keys.filter(k=>world.marks[k]!==1);
 const guilty=culprit(world,lead);
 const involvesGuilty=k=>{
  const [grid,row,col]=address(n,k),[a,b]=pairs[grid];
  return guilty[a]===row&&guilty[b]===col;
 };
 const simple=keys.map(a=>({kind:'fact',a,yes:world.marks[a]===1}));
 const options=simple.filter(c=>!c.yes||!involvesGuilty(c.a));
 const specials=[];
 if(level>0){
  // Pair a true statement and a false one from different grids.
  for(const a of yes)for(const b of no){
   if(Math.floor(a/(n*n))===Math.floor(b/(n*n)))continue;
   const [left,right]=draw(2)?[a,b]:[b,a];
   specials.push({kind:'xor',a:left,b:right});
  }
 }
 if(level===3){
  for(const speaker of shuffle(Array.from({length:n},(_,i)=>i),draw)){
   const a=draw(keys.length);
   const claim={kind:'witness',a,speaker,yes:(world.marks[a]===1)===(speaker!==guilty[0])};
   const survivors=worlds.filter(w=>accepts(w,claim,lead));
   if(survivors.length>40&&survivors.length<worlds.length-40)specials.unshift(claim);
  }
 }
 let best=null,bestScore=Infinity;
 for(let trial=0;trial<8;trial++){
  const clues=[];
  let left=worlds;
  const add=c=>{
   const next=left.filter(w=>accepts(w,c,lead));
   if(next.length===left.length)return false;
   clues.push(c);left=next;return true;
  };
  const candidates=shuffle(options.slice(),draw);
  const joins=shuffle(specials.filter(c=>c.kind==='xor'),draw);
  if(level===3){
   const witnesses=shuffle(specials.filter(c=>c.kind==='witness'),draw);
   for(const c of witnesses)if(clues.length<2)add(c);
  }
  if(level===0)add(candidates.find(c=>c.yes));
  const alternatives=[0,1,1,2][level];
  for(let i=0;i<alternatives;i++)add(joins[i]);
  const limit=[2,1,2,1][level];
  for(const c of candidates){
   if(left.length===1)break;
   if(c.yes&&clues.filter(c=>c.kind==='fact'&&c.yes).length>=limit)continue;
   add(c);
  }
  // Negative facts alone can separate any two distinct worlds.
  if(left.length!==1)throw Error('Case underdetermined');
  // Remove redundant clues, preferring to keep lies and alternatives.
  for(let i=clues.length-1;i>=0;i--){
   const other=clues.filter((_,j)=>j!==i);
   if(solve(n,other,lead).length===1)clues.splice(i,1);
  }
  const kinds=type=>clues.filter(c=>c.kind===type).length;
  const coverage=new Set(clues.flatMap(c=>[c.a,c.b].filter(Number.isInteger).map(k=>address(n,k)[0])));
  const score=Math.abs(clues.length-[4,5,7,8][level])+4*(3-coverage.size)
   +5*Math.abs(kinds('xor')-alternatives)+(level===3?8*(2-kinds('witness')):0)
   +(level===0&&!clues.some(c=>c.yes)?5:0);
  if(score<bestScore){best=clues;bestScore=score;}
  if(!score)break;
 }
 return shuffle(best,draw);
}
export function puzzle(number){
 if(!Number.isInteger(number)||number<1||number>maxCase)throw RangeError('Invalid case');
 const draw=generator(Math.imul(number,0x9e3779b9)^0x7ac01973);
 const setting=settings[(number-1)%bookSize],cycle=Math.floor((number-1)/bookSize);
 const level=number<=2?0:number<=4?1:number<=9?2:cycle===0?3:[1,2,3,2,3][(number-bookSize-1)%5];
 const n=level<2?3:4;
 const sets=[setting.people,setting.places,setting.items].map(names=>shuffle(names.slice(0,n),draw));
 const pool=possibilities(n),world=pool[draw(pool.length)];
 const lead={category:1+draw(2),value:draw(n)};
 const clues=cluesFor(n,world,lead,level,draw);
 return {number,n,level,sets,title:setting.title,intro:setting.intro,reveal:setting.reveal,
  lead,clues,answer:culprit(world,lead),solution:world.marks,witnesses:clues.some(c=>c.kind==='witness')};
}
export function describe(p,k,yes=true){
 const [grid,row,col]=address(p.n,k);
 const [who,where,what]=p.sets;
 if(grid===0)return who[row]+(yes?' was':' wasn’t')+' in the '+where[col].toLowerCase();
 if(grid===1)return who[row]+(yes?' had':' didn’t have')+' the '+what[col].toLowerCase();
 return 'The '+what[col].toLowerCase()+(yes?' was':' wasn’t')+' in the '+where[row].toLowerCase();
}
export function evidence(p,c){
 if(c.kind==='xor')return 'Exactly one is true. '+describe(p,c.a)+'. '+describe(p,c.b)+'.';
 if(c.kind==='witness')return p.sets[0][c.speaker]+' says, “'+describe(p,c.a,c.yes)+'.”';
 return describe(p,c.a,c.yes)+'.';
}
export function leadText(p){
 const {category,value}=p.lead;
 return 'The culprit '+(category===1?'was in':'carried')+' the '+p.sets[category][value].toLowerCase()+'.';
}
export function fresh(p){
 return {marks:Array(p.n*p.n*3).fill(0),crossed:[],grid:0,history:[],guess:[-1,-1,-1],wrong:0,hints:0,solved:false};
}
export function accused(p,guess){
 return Array.isArray(guess)&&guess.length===3&&p.answer.every((a,i)=>a===guess[i]);
}
export function valid(p,s){
 const ints=(a,max)=>Array.isArray(a)&&a.every(x=>Number.isInteger(x)&&x>=0&&x<max);
 const mark=m=>Array.isArray(m)&&m.length===3*p.n*p.n&&m.every(v=>[-1,0,1].includes(v));
 return !!s&&mark(s.marks)&&Array.isArray(s.history)&&s.history.length<=80&&s.history.every(mark)&&
  [0,1,2].includes(s.grid)&&ints(s.crossed,p.clues.length)&&
  Array.isArray(s.guess)&&s.guess.length===3&&s.guess.every(v=>Number.isInteger(v)&&v>=-1&&v<p.n)&&
  [s.wrong,s.hints].every(k=>Number.isSafeInteger(k)&&k>=0)&&typeof s.solved==='boolean'&&
  (!s.solved||accused(p,s.guess));
}
// Only manual marks are saved. Crosses implied by a tick disappear as
// soon as that tick is undone. Never alter a mark on another sheet.
export function shown(p,s){
 const display=s.marks.slice();
 for(const [k,v] of s.marks.entries())if(v===1){
  for(const j of group(p.n,k).flat())if(!display[j])display[j]=-1;
 }
 return display;
}
export function markCell(p,s,k){
 if(s.solved||!Number.isInteger(k)||k<0||k>=s.marks.length)return false;
 const prev=s.marks[k],value=prev===1?0:prev===-1?1:-1;
 if(!prev&&shown(p,s)[k])return false;
 s.history.push(s.marks.slice());
 if(s.history.length>80)s.history.shift();
 if(value===1)for(const j of group(p.n,k).flat())if(s.marks[j]===1)s.marks[j]=0;
 s.marks[k]=value;return true;
}
export function hint(p,s){
 const flags=shown(p,s);
 const wrong=s.marks.findIndex((v,k)=>v&&p.solution[k]!==v);
 if(wrong>=0)return {k:wrong,text:'Review this mark. It conflicts with the evidence.'};
 for(const [i,c] of p.clues.entries())if(c.kind==='fact'&&!flags[c.a]){
  return {k:c.a,text:'Clue '+(i+1)+' gives a direct mark. '+evidence(p,c)};
 }
 for(const [k,v] of flags.entries())if(!v){
  for(const line of group(p.n,k))if(line.every(j=>j===k||flags[j]===-1)){
   return {k,text:'Every other option in this line is ruled out. '+describe(p,k)+'.'};
  }
 }
 // Reduce the set of worlds with what the player has already established.
 // Then find a short subset of the remaining evidence implying a new mark.
 const left=possibilities(p.n).filter(w=>flags.every((v,k)=>!v||v===w.marks[k]));
 function forced(worlds,ids){
  for(const value of [1,-1])for(const [k,v] of flags.entries()){
   if(!v&&worlds.every(w=>w.marks[k]===value)){
    const why=!ids.length?'Your other marks imply this. ':ids.length===1?'Use clue '+ids[0]+'. ':'Combine clues '+ids.join(', ')+'. ';
    return {k,text:why+describe(p,k,value===1)+'.'};
   }
  }
 }
 const implied=forced(left,[]);
 if(implied)return implied;
 for(let count=1;count<=p.clues.length;count++){
  function search(start,rows,ids){
   if(ids.length===count)return forced(rows,ids);
   for(let i=start;i<=p.clues.length-count+ids.length;i++){
    const subset=rows.filter(w=>accepts(w,p.clues[i],p.lead));
    if(subset.length===rows.length)continue;
    const found=search(i+1,subset,ids.concat(i+1));
    if(found)return found;
   }
  }
  const next=search(0,left,[]);
  if(next)return next;
 }
 return {k:-1,text:'Every pairing is settled. Use the lead to name the culprit.'};
}
