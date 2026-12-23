// The sockets lie on a circle. Two chords cross if and only if their four
// ends alternate around the rim, independent of screen size and orientation.
function between(x,a,b){return a<b?x>a&&x<b:x>b&&x<a}
function crosses([a,b],[c,d]){
 return a!==c&&a!==d&&b!==c&&b!==d&&between(a,c,d)!==between(b,c,d);
}
export function crossings(edges,pos){
 const lines=edges.map(([a,b])=>[pos[a],pos[b]]);
 let count=0;
 for(let i=1;i<lines.length;i++)for(let j=0;j<i;j++)if(crosses(lines[i],lines[j]))count++;
 return count;
}
export function valid(pos,puzzle){
 return Array.isArray(pos)&&pos.length===puzzle.start.length&&
  new Set(pos).size===pos.length&&Array.from(pos).every(i=>Number.isInteger(i)&&i>=0&&i<puzzle.slots);
}
// Move a peg into a vacant socket, or exchange two occupied sockets.
export function move(pos,from,to,slots){
 const i=pos.indexOf(from),j=pos.indexOf(to);
 if(i===-1||from===to||!Number.isInteger(to)||to<0||to>=slots)return null;
 const next=pos.slice();
 next[i]=to;
 if(j>=0)next[j]=from;
 return next;
}
export function puzzle(level){
 if(!Number.isSafeInteger(level)||level<1)throw new RangeError('Level must be a positive integer');
 if(level===1)return {slots:8,start:[1,5,3,7],edges:[[0,1],[2,3]]};
 let seed=Math.imul(level,0x9e3779b9)>>>0;
 const draw=k=>Math.floor(((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)*k);
 function shuffle(arr){
  for(let i=arr.length-1;i>0;i--){
   const j=draw(i+1);
   [arr[i],arr[j]]=[arr[j],arr[i]];
  }
  return arr;
 }
 const n=level<4?6:level<7?7:level<10?8:level<14?9:level<18?10:9+draw(4);
 const slots=n+4;
 const edges=[];
 // First build an untied chain with occasional breaks, then lace the
 // interior with non-intersecting diagonals. Every peg holds a rope.
 for(let i=0;i<n-1;i++){
  if(i%2&&i<n-2&&(level===2||draw(4)===0))continue;
  edges.push([i,i+1]);
 }
 const candidates=[];
 for(let i=0;i<n;i++)for(let j=i+2;j<n;j++)if(j-i<n-1)candidates.push([i,j]);
 let extras=level<4?0:level<8?1:level<12?2:2+draw(2);
 for(const line of shuffle(candidates)){
  if(!extras)break;
  if(edges.some(edge=>crosses(edge,line)))continue;
  if(line.some(i=>edges.filter(edge=>edge.includes(i)).length>=3))continue;
  edges.push(line);
  extras--;
 }
 // The identity order is always a solution. Select an interesting scramble
 // near the requested difficulty without any unbounded regeneration loop.
 const target=level===2?2:Math.min(level,13)+draw(Math.min(7,Math.floor(level/3)));
 let start,best=Infinity;
 for(let i=0;i<60;i++){
  const trial=shuffle(Array.from({length:slots},(_,k)=>k)).slice(0,n);
  const x=crossings(edges,trial);
  if(x&&Math.abs(target-x)<best){
   start=trial;
   best=Math.abs(target-x);
   if(best===0)break;
  }
 }
 if(!start){
  start=Array.from({length:n},(_,k)=>k);
  [start[1],start[2]]=[2,1];
 }
 return {slots,start,edges:shuffle(edges)};
}

// Aim for the nearest rotation or reflection of an untied arrangement.
// Each suggestion increases the number of aligned pegs, even if an extra
// crossing is temporarily needed. Following hints can never lead to a cycle.
export function hint({slots,edges},pos){
 if(!crossings(edges,pos))return null;
 let aligned=-1,score=Infinity,pair=null;
 for(const direction of [1,-1])for(let offset=0;offset<slots;offset++){
  const goal=pos.map((_,i)=>(slots+offset+direction*Math.floor(i*slots/pos.length))%slots);
  const current=pos.filter((s,i)=>s===goal[i]).length;
  if(current<aligned)continue;
  if(current>aligned){aligned=current;score=Infinity;}
  pos.forEach((s,i)=>{
   const next=move(pos,s,goal[i],slots);
   if(!next)return;
   const cost=crossings(edges,next)*100-next.filter((v,k)=>v===goal[k]).length;
   if(cost<score){score=cost;pair=[s,goal[i]];}
  });
 }
 // Prefer an immediate win over following a particular target arrangement.
 if(score>0)for(const s of pos)for(let k=0;k<slots;k++){
  const next=move(pos,s,k,slots);
  if(next&&!crossings(edges,next))return [s,k];
 }
 return pair;
}
